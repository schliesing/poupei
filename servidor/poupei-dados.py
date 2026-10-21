#!/usr/bin/env python3
"""PouPei — serviço de dados por conta (multi-tenant por e-mail), assinatura e lembretes.

Roda só em 127.0.0.1. Quem chama é o nginx, depois do login Google (oauth2-proxy):
o e-mail da conta chega no cabeçalho X-Poupei-Email, que o nginx preenche a partir do
porteiro — nunca do navegador. A única rota sem login é o webhook do Stripe, que é
conferido pela assinatura criptográfica do próprio Stripe.

Rotas:
  GET  /api/acesso            -> se a conta pode usar o app (assinatura, teste grátis ou dono)
  POST /api/assinar           -> abre o checkout do Stripe (R$ 19,90/mês, 7 dias grátis na 1ª vez)
  POST /api/portal            -> portal do Stripe para trocar cartão ou cancelar
  POST /api/stripe/webhook    -> o Stripe avisa pagamento, renovação, falha e cancelamento
  GET  /api/estado            -> dados da conta (só com acesso liberado)
  PUT  /api/estado            -> mescla os dados do aparelho com os do servidor
  GET  /api/push/chave        -> chave pública para o navegador assinar os lembretes
  POST /api/push/inscrever    -> guarda a inscrição de lembretes do aparelho
  POST /api/push/sair         -> remove a inscrição do aparelho
"""
import hashlib, hmac, json, os, re, sqlite3, threading, time, urllib.parse, urllib.request
from datetime import datetime, timezone, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

BANCO = os.environ.get("POUPEI_BANCO", "/var/lib/poupei/poupei.db")
PORTA = int(os.environ.get("POUPEI_PORTA", "4790"))
SITE = os.environ.get("POUPEI_SITE", "https://poupei.licitatech.online")
DONOS = {e.strip().lower() for e in os.environ.get("POUPEI_DONOS", "").split(",") if e.strip()}
STRIPE_KEY = os.environ.get("POUPEI_STRIPE_KEY", "")
STRIPE_PRICE = os.environ.get("POUPEI_STRIPE_PRICE", "")
STRIPE_WHSEC = os.environ.get("POUPEI_STRIPE_WEBHOOK_SECRET", "")
STRIPE_PORTAL = os.environ.get("POUPEI_STRIPE_PORTAL", "")
VAPID_PUBLICA = os.environ.get("POUPEI_VAPID_PUBLICA", "")
DIAS_TESTE = 7
CARENCIA = timedelta(days=3)  # pagamento atrasado ainda usa por 3 dias
LIMITE = 2 * 1024 * 1024
EMAIL_OK = re.compile(r"^[^@\s]{1,64}@[^@\s]{1,190}$")
trava = threading.Lock()


def agora():
    return datetime.now(timezone.utc)


def iso(d=None):
    return (d or agora()).isoformat(timespec="seconds")


def conectar():
    c = sqlite3.connect(BANCO, timeout=10)
    c.execute("pragma journal_mode=wal")
    c.execute("pragma foreign_keys=on")
    return c


def preparar():
    os.makedirs(os.path.dirname(BANCO), exist_ok=True)
    with conectar() as c:
        c.executescript("""
        create table if not exists contas (
          email text primary key,
          criada_em text not null,
          ultimo_acesso text not null,
          plano text not null default 'gratis',
          situacao text not null default 'ativa',
          valida_ate text
        );
        create table if not exists estados (
          email text primary key references contas(email) on delete cascade,
          versao integer not null,
          dados text not null,
          atualizado text not null
        );
        create table if not exists push_inscricoes (
          endpoint text primary key,
          email text not null references contas(email) on delete cascade,
          dados text not null,
          criada_em text not null,
          falhas integer not null default 0
        );
        create table if not exists avisos_enviados (
          email text not null,
          dia text not null,
          tipo text not null,
          enviado_em text not null,
          primary key (email, dia)
        );
        """)
        colunas = {r[1] for r in c.execute("pragma table_info(contas)")}
        for nome, tipo in (("stripe_cliente", "text"), ("stripe_assinatura", "text"), ("assinatura_status", "text"),
                           ("periodo_fim", "text"), ("teste_usado", "integer not null default 0")):
            if nome not in colunas:
                c.execute(f"alter table contas add column {nome} {tipo}")


# ---------- regras de acesso ----------
def situacao_acesso(linha):
    """linha = dict da tabela contas. Devolve (liberado, motivo)."""
    if linha["email"] in DONOS:
        return True, "dono"
    st = linha.get("assinatura_status") or ""
    fim = linha.get("periodo_fim")
    fim_d = datetime.fromisoformat(fim) if fim else None
    if fim_d and agora() > fim_d + CARENCIA and st != "trialing":
        return False, "vencida"
    if st in ("active", "trialing"):
        return True, st
    if st == "past_due" and fim_d and agora() <= fim_d + CARENCIA:
        return True, "past_due"
    return False, st or "sem_assinatura"


def ler_conta(c, email):
    c.row_factory = sqlite3.Row
    r = c.execute("select * from contas where email=?", (email,)).fetchone()
    c.row_factory = None
    return dict(r) if r else None


# ---------- Stripe ----------
def _achatar(d, prefixo=""):
    itens = []
    for k, v in d.items():
        chave = f"{prefixo}[{k}]" if prefixo else k
        if isinstance(v, dict):
            itens += _achatar(v, chave)
        elif isinstance(v, list):
            for i, x in enumerate(v):
                itens += _achatar(x, f"{chave}[{i}]") if isinstance(x, dict) else [(f"{chave}[{i}]", str(x))]
        elif v is not None:
            itens.append((chave, "true" if v is True else "false" if v is False else str(v)))
    return itens


def stripe(metodo, caminho, dados=None):
    corpo = urllib.parse.urlencode(_achatar(dados or {})).encode() if dados else None
    req = urllib.request.Request("https://api.stripe.com/v1" + caminho, data=corpo, method=metodo,
                                 headers={"Authorization": f"Bearer {STRIPE_KEY}", "Stripe-Version": "2024-06-20"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        raise RuntimeError(json.loads(e.read()).get("error", {}).get("message", str(e)))


def assinatura_para_conta(sub):
    fim = sub.get("current_period_end") or (sub.get("items", {}).get("data") or [{}])[0].get("current_period_end")
    if sub.get("status") == "trialing" and sub.get("trial_end"):
        fim = sub["trial_end"]
    return {
        "stripe_cliente": sub.get("customer"),
        "stripe_assinatura": sub.get("id"),
        "assinatura_status": sub.get("status"),
        "periodo_fim": iso(datetime.fromtimestamp(fim, timezone.utc)) if fim else None,
        "plano": "mensal",
    }


def gravar_assinatura(email, sub):
    campos = assinatura_para_conta(sub)
    with trava, conectar() as c:
        c.execute("insert into contas(email, criada_em, ultimo_acesso) values(?,?,?) on conflict(email) do nothing", (email, iso(), iso()))
        c.execute("update contas set stripe_cliente=?, stripe_assinatura=?, assinatura_status=?, periodo_fim=?, plano=?, teste_usado=1 where email=?",
                  (campos["stripe_cliente"], campos["stripe_assinatura"], campos["assinatura_status"], campos["periodo_fim"], campos["plano"], email))


def email_da_assinatura(sub):
    email = (sub.get("metadata") or {}).get("email")
    if email:
        return email.lower()
    with conectar() as c:
        r = c.execute("select email from contas where stripe_assinatura=? or stripe_cliente=?", (sub.get("id"), sub.get("customer"))).fetchone()
    return r[0] if r else None


def conferir_assinatura_stripe(cabecalho, corpo):
    try:
        partes = dict(p.split("=", 1) for p in cabecalho.split(","))
        t = int(partes["t"])
        esperado = hmac.new(STRIPE_WHSEC.encode(), f"{t}.".encode() + corpo, hashlib.sha256).hexdigest()
        assinaturas = [v for k, v in (p.split("=", 1) for p in cabecalho.split(",")) if k == "v1"]
        return abs(time.time() - t) < 300 and any(hmac.compare_digest(esperado, s) for s in assinaturas)
    except Exception:
        return False


def tratar_evento(ev):
    tipo, obj = ev.get("type") or "", ev.get("data", {}).get("object", {})
    if tipo == "checkout.session.completed" and obj.get("mode") == "subscription":
        email = (obj.get("client_reference_id") or "").lower()
        if email and obj.get("subscription"):
            gravar_assinatura(email, stripe("GET", f"/subscriptions/{obj['subscription']}"))
    elif tipo.startswith("customer.subscription."):
        email = email_da_assinatura(obj)
        if email:
            gravar_assinatura(email, obj)
    elif tipo in ("invoice.paid", "invoice.payment_failed") and obj.get("subscription"):
        sub = stripe("GET", f"/subscriptions/{obj['subscription']}")
        email = email_da_assinatura(sub)
        if email:
            gravar_assinatura(email, sub)


# ---------- dados ----------
def mesclar(a, b):
    """a = o que está no servidor, b = o que o aparelho mandou."""
    if not a:
        return b
    m = dict(a)
    apagados = sorted(set(a.get("apagados") or []) | set(b.get("apagados") or []))
    lanc = {l["id"]: l for l in (a.get("lanc") or []) if isinstance(l, dict) and "id" in l}
    for l in b.get("lanc") or []:
        if isinstance(l, dict) and "id" in l:
            lanc[l["id"]] = l
    apag = set(apagados)
    m["lanc"] = [l for i, l in lanc.items() if i not in apag]
    m["apagados"] = apagados[-5000:]
    m["xp"] = max(a.get("xp") or 0, b.get("xp") or 0)
    m["medalhas"] = sorted(set(a.get("medalhas") or []) | set(b.get("medalhas") or []))
    m["missoesFeitas"] = {**(a.get("missoesFeitas") or {}), **(b.get("missoesFeitas") or {})}
    m["viuPlano"] = bool(a.get("viuPlano") or b.get("viuPlano"))
    oa, ob = a.get("ofensiva") or {}, b.get("ofensiva") or {}
    m["ofensiva"] = ob if (ob.get("ultimo") or "", ob.get("dias") or 0) >= (oa.get("ultimo") or "", oa.get("dias") or 0) else oa
    if (b.get("perfilEm") or "") >= (a.get("perfilEm") or ""):
        for k in ("perfil", "rendaMes", "perfilEm"):
            if k in b:
                m[k] = b[k]
    return m


class Api(BaseHTTPRequestHandler):
    server_version = "poupei-dados"

    def log_message(self, fmt, *args):
        pass

    def responder(self, codigo, obj):
        corpo = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(codigo)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)

    def corpo(self):
        tam = int(self.headers.get("Content-Length") or 0)
        if tam < 0 or tam > LIMITE:
            raise ValueError("tamanho")
        return self.rfile.read(tam) if tam else b""

    def conta(self):
        email = (self.headers.get("X-Poupei-Email") or "").strip().lower()
        if self.client_address[0] != "127.0.0.1" or not EMAIL_OK.match(email):
            self.responder(401, {"erro": "sem login"})
            return None
        with conectar() as c:
            c.execute("insert into contas(email, criada_em, ultimo_acesso) values(?,?,?) "
                      "on conflict(email) do update set ultimo_acesso=excluded.ultimo_acesso", (email, iso(), iso()))
        return email

    def liberado(self, email):
        with conectar() as c:
            ok, _ = situacao_acesso(ler_conta(c, email))
        if not ok:
            self.responder(402, {"erro": "assinatura necessária"})
        return ok

    def rota(self):
        return self.path.split("?")[0]

    def do_GET(self):
        r = self.rota()
        if r == "/api/saude":
            return self.responder(200, {"ok": True})
        if r == "/api/push/chave":
            return self.responder(200, {"chave": VAPID_PUBLICA})
        email = self.conta()
        if not email:
            return
        if r == "/api/acesso":
            with conectar() as c:
                linha = ler_conta(c, email)
            ok, motivo = situacao_acesso(linha)
            return self.responder(200, {"email": email, "liberado": ok, "situacao": motivo, "periodo_fim": linha.get("periodo_fim"),
                                        "teste_disponivel": not linha.get("teste_usado"), "dias_teste": DIAS_TESTE, "preco": "R$ 19,90/mês",
                                        "assinante": bool(linha.get("stripe_cliente"))})
        if r == "/api/estado":
            if not self.liberado(email):
                return
            with conectar() as c:
                row = c.execute("select versao, dados, atualizado from estados where email=?", (email,)).fetchone()
            if not row:
                return self.responder(200, {"versao": 0, "estado": None, "atualizado": None})
            return self.responder(200, {"versao": row[0], "estado": json.loads(row[1]), "atualizado": row[2]})
        self.responder(404, {"erro": "não encontrado"})

    def do_POST(self):
        r = self.rota()
        if r == "/api/stripe/webhook":
            try:
                corpo = self.corpo()
            except ValueError:
                return self.responder(413, {"erro": "tamanho"})
            if not conferir_assinatura_stripe(self.headers.get("Stripe-Signature") or "", corpo):
                return self.responder(400, {"erro": "assinatura inválida"})
            try:
                tratar_evento(json.loads(corpo))
            except Exception as e:  # o Stripe tenta de novo se não receber 2xx
                return self.responder(500, {"erro": str(e)[:200]})
            return self.responder(200, {"recebido": True})
        email = self.conta()
        if not email:
            return
        if r == "/api/assinar":
            with conectar() as c:
                linha = ler_conta(c, email)
            pedido = {
                "mode": "subscription", "line_items": [{"price": STRIPE_PRICE, "quantity": 1}],
                "client_reference_id": email, "locale": "pt-BR", "allow_promotion_codes": True,
                "success_url": f"{SITE}/?assinatura=ok", "cancel_url": f"{SITE}/?assinatura=cancelada",
                "subscription_data": {"metadata": {"email": email}},
            }
            if linha.get("stripe_cliente"):
                pedido["customer"] = linha["stripe_cliente"]
            else:
                pedido["customer_email"] = email
            if not linha.get("teste_usado"):
                pedido["subscription_data"]["trial_period_days"] = DIAS_TESTE
            try:
                sessao = stripe("POST", "/checkout/sessions", pedido)
            except RuntimeError as e:
                return self.responder(502, {"erro": str(e)[:200]})
            return self.responder(200, {"url": sessao["url"]})
        if r == "/api/portal":
            with conectar() as c:
                linha = ler_conta(c, email)
            if not linha.get("stripe_cliente"):
                return self.responder(404, {"erro": "sem assinatura"})
            dados = {"customer": linha["stripe_cliente"], "return_url": f"{SITE}/"}
            if STRIPE_PORTAL:
                dados["configuration"] = STRIPE_PORTAL
            try:
                return self.responder(200, {"url": stripe("POST", "/billing_portal/sessions", dados)["url"]})
            except RuntimeError as e:
                return self.responder(502, {"erro": str(e)[:200]})
        if r in ("/api/push/inscrever", "/api/push/sair"):
            try:
                insc = json.loads(self.corpo() or b"{}").get("inscricao") or {}
                endpoint = insc.get("endpoint", "")
                assert endpoint.startswith("https://") and len(endpoint) < 1000
            except Exception:
                return self.responder(400, {"erro": "inscrição inválida"})
            with trava, conectar() as c:
                if r.endswith("sair"):
                    c.execute("delete from push_inscricoes where endpoint=? and email=?", (endpoint, email))
                else:
                    c.execute("insert into push_inscricoes(endpoint, email, dados, criada_em) values(?,?,?,?) "
                              "on conflict(endpoint) do update set email=excluded.email, dados=excluded.dados, falhas=0",
                              (endpoint, email, json.dumps(insc), iso()))
            return self.responder(200, {"ok": True})
        self.responder(404, {"erro": "não encontrado"})

    def do_PUT(self):
        if self.rota() != "/api/estado":
            return self.responder(404, {"erro": "não encontrado"})
        email = self.conta()
        if not email or not self.liberado(email):
            return
        try:
            novo = json.loads(self.corpo()).get("estado")
            assert isinstance(novo, dict) and isinstance(novo.get("lanc", []), list)
        except Exception:
            return self.responder(400, {"erro": "estado inválido"})
        with trava, conectar() as c:
            row = c.execute("select versao, dados from estados where email=?", (email,)).fetchone()
            mesclado = mesclar(json.loads(row[1]) if row else None, novo)
            versao = (row[0] if row else 0) + 1
            quando = iso()
            c.execute("insert into estados(email, versao, dados, atualizado) values(?,?,?,?) "
                      "on conflict(email) do update set versao=excluded.versao, dados=excluded.dados, atualizado=excluded.atualizado",
                      (email, versao, json.dumps(mesclado, ensure_ascii=False), quando))
        self.responder(200, {"versao": versao, "estado": mesclado, "atualizado": quando})


if __name__ == "__main__":
    preparar()
    ThreadingHTTPServer(("127.0.0.1", PORTA), Api).serve_forever()
