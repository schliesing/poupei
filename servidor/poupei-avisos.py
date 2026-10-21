#!/usr/bin/env python3
"""PouPei — lembretes por notificação (roda de hora em hora pelo cron).

Para cada conta com lembretes ligados e acesso liberado, escolhe NO MÁXIMO um lembrete
por dia, no horário que a pessoa escolheu (padrão 20h), nunca entre 22h e 8h.
O tom é de jogo e de convite: sequência, XP, missão quase pronta, dia de pagamento.
"""
import json, os, random, sqlite3, sys
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib.util
_spec = importlib.util.spec_from_file_location("dados", os.path.join(os.path.dirname(os.path.abspath(__file__)), "poupei-dados.py"))
dados = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(dados)
from pywebpush import webpush, WebPushException

BR = timezone(timedelta(hours=-3))
VAPID_PRIVADA = os.environ.get("POUPEI_VAPID_PRIVADA", "")
CONTATO = "mailto:" + (sorted(dados.DONOS)[0] if dados.DONOS else "contato@licitatech.online")
FIXAS = {"moradia": "o aluguel", "luz": "a conta de luz", "agua": "a conta de água", "internet": "a internet", "cartao": "a fatura do cartão"}
NIVEIS = [(0, "Semente"), (100, "Broto"), (250, "Poupador"), (500, "Organizado"), (900, "Estrategista"), (1400, "Blindado"), (2000, "Decolando"), (3000, "Guardião do Cofre")]


def escolher(estado, agora):
    """Devolve (tipo, título, texto, link) ou None. A ordem é a prioridade."""
    perfil = estado.get("perfil") or {}
    hoje = agora.date().isoformat()
    mes = hoje[:7]
    lanc = estado.get("lanc") or []
    do_mes = [l for l in lanc if (l.get("data") or "").startswith(mes) and l.get("tipo") != "renda"]
    lancou_hoje = any((l.get("criado") or "")[:10] == hoje or l.get("data") == hoje for l in lanc if not l.get("demo"))
    of = estado.get("ofensiva") or {}
    dias = of.get("dias") or 0
    ontem = (agora.date() - timedelta(days=1)).isoformat()
    xp = estado.get("xp") or 0
    prox = next(((x, n) for x, n in NIVEIS if x > xp), None)
    nome = (perfil.get("nome") or "").split(" ")[0]
    oi = f"{nome}, " if nome else ""

    if agora.day == (perfil.get("diaPagamento") or 0) and agora.hour < 13:
        return ("pagamento", "Dia de pagamento! 💰", random.choice([
            f"{oi}antes de gastar, separe a parte do seu cofrinho. Quem guarda primeiro, sobe de nível mais rápido.",
            "Salário chegou? Lance a renda e veja o seu plano andar alguns passos hoje."]), "/#plano")
    if lancou_hoje:
        return None
    if dias >= 2 and of.get("ultimo") == ontem:
        return ("sequencia", f"🔥 {dias} dias seguidos!", random.choice([
            f"{oi}sua sequência está acesa. Um lançamento rapidinho hoje e ela vira {dias + 1}.",
            f"Não deixa a chama apagar: lance os gastos de hoje e ganhe +15 XP de sequência."]), "/#lancar")
    faltando = [c for c in FIXAS if not any(l.get("cat") == c for l in do_mes)]
    if agora.day >= 8 and faltando:
        return ("fixas", "Uma conta sumiu por aqui 🧾", random.choice([
            f"{FIXAS[faltando[0]].capitalize()} ainda não apareceu este mês. Lançar agora te deixa mais perto da missão Contas em dia (+80 XP).",
            f"Faltam {len(faltando)} conta(s) fixa(s) no mês. Complete e veja o seu plano ficar mais certinho."]), "/#lancar")
    if prox and prox[0] - xp <= 30:
        return ("nivel", f"Quase lá: nível {prox[1]} 🌱", f"Faltam só {prox[0] - xp} XP. Três lançamentos e você sobe de nível.", "/#lancar")
    if agora.weekday() == 6:
        return ("semana", "Fechamento da semana ✨", random.choice([
            f"{oi}como foi a semana? Lance o que faltou e veja para onde o dinheiro foi.",
            "Domingo é dia de conferir: suas missões da semana renovam amanhã. Ainda dá para completar uma hoje."]), "/#conquistas")
    return ("diario", random.choice(["Como foi o dia? 🌙", "10 segundinhos? 🐷", "Seu porquinho sente sua falta 🐷"]), random.choice([
        f"{oi}lance o que gastou hoje e ganhe +10 XP. Pequenas escolhas, grandes conquistas.",
        "Um gasto lançado hoje é um gargalo a menos amanhã. Bora?",
        "Lançar agora leva menos tempo que ler esta mensagem. +10 XP te esperando."]), "/#lancar")


def enviar(insc, titulo, texto, link):
    webpush(subscription_info=insc, data=json.dumps({"titulo": titulo, "texto": texto, "link": link}, ensure_ascii=False),
            vapid_private_key=VAPID_PRIVADA, vapid_claims={"sub": CONTATO}, ttl=6 * 3600)


def main(forcar_email=None):
    agora = datetime.now(BR)
    c = dados.conectar()
    contas = c.execute("select distinct email from push_inscricoes").fetchall()
    enviados = 0
    for (email,) in contas:
        if forcar_email and email != forcar_email:
            continue
        linha = dados.ler_conta(c, email)
        if not linha or not dados.situacao_acesso(linha)[0]:
            continue
        row = c.execute("select dados from estados where email=?", (email,)).fetchone()
        estado = json.loads(row[0]) if row else {}
        perfil = estado.get("perfil") or {}
        if perfil.get("lembretes") is False:
            continue
        hora = int(perfil.get("horaAviso") or 20)
        if not forcar_email:
            if agora.hour < 8 or agora.hour >= 22:
                continue
            if agora.hour != hora and not (agora.hour == 9 and agora.day == (perfil.get("diaPagamento") or 0)):
                continue
            if c.execute("select 1 from avisos_enviados where email=? and dia=?", (email, agora.date().isoformat())).fetchone():
                continue
        escolha = escolher(estado, agora) if estado.get("perfil") else ("boasvindas", "Seu PouPei está pronto 🐷", "Complete o seu perfil e ganhe os primeiros XP.", "/")
        if not escolha:
            continue
        tipo, titulo, texto, link = escolha
        for endpoint, insc in c.execute("select endpoint, dados from push_inscricoes where email=?", (email,)).fetchall():
            try:
                enviar(json.loads(insc), titulo, texto, link)
                enviados += 1
            except WebPushException as e:
                codigo = getattr(e.response, "status_code", 0)
                if codigo in (404, 410):  # aparelho desinstalou ou revogou: remove
                    c.execute("delete from push_inscricoes where endpoint=?", (endpoint,))
                else:
                    c.execute("update push_inscricoes set falhas=falhas+1 where endpoint=?", (endpoint,))
        c.execute("insert or replace into avisos_enviados(email, dia, tipo, enviado_em) values(?,?,?,?)", (email, agora.date().isoformat(), tipo, dados.iso()))
        c.commit()
    c.close()
    print(f"lembretes enviados: {enviados}")


if __name__ == "__main__":
    main(sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == "--agora" else None)
