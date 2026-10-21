/* PouPei — painel de finanças gamificado.
   A "planilha" roda por baixo: lançamentos, resumo e plano são tabelas
   calculadas aqui e exportáveis para .xlsx com fórmulas de verdade. */

// ---------- Dados base ----------
const I3D = (n) => `/icons/3d/${n}.webp`;
const im = (n, cls = 'i3d') => `<img class="${cls}" src="${I3D(n)}" alt="">`;
const tile = (n, tom = '', tam = '') => `<span class="tile ${tam} ${tom}">${im(n, '')}</span>`;

const CATS = [
  { id: 'moradia', nome: 'Moradia', img: 'casa', cor: '#5DBB86', teto: .28, tipo: 'essencial', fixa: true },
  { id: 'luz', nome: 'Luz', img: 'luz', cor: '#F5C451', teto: .04, tipo: 'essencial', fixa: true },
  { id: 'agua', nome: 'Água', img: 'agua', cor: '#6FA3E3', teto: .02, tipo: 'essencial', fixa: true },
  { id: 'internet', nome: 'Internet e celular', img: 'internet', cor: '#8FB8E8', teto: .04, tipo: 'essencial', fixa: true },
  { id: 'cartao', nome: 'Cartão de crédito', img: 'cartao', cor: '#EE7470', teto: .12, tipo: 'divida', fixa: true },
  { id: 'mercado', nome: 'Mercado', img: 'mercado', cor: '#F4A784', teto: .15, tipo: 'essencial' },
  { id: 'transporte', nome: 'Transporte', img: 'carro', cor: '#7FC8C2', teto: .10, tipo: 'essencial' },
  { id: 'saude', nome: 'Saúde', img: 'saude', cor: '#F29BA0', teto: .07, tipo: 'essencial' },
  { id: 'educacao', nome: 'Educação', img: 'livros', cor: '#A9B7E0', teto: .05, tipo: 'essencial' },
  { id: 'lazer', nome: 'Lazer e delivery', img: 'festa', cor: '#F7B267', teto: .08, tipo: 'desejo' },
  { id: 'assinaturas', nome: 'Assinaturas', img: 'tv', cor: '#9AD1A8', teto: .03, tipo: 'desejo' },
  { id: 'outros', nome: 'Outros', img: 'caixa', cor: '#C5CAD3', teto: .04, tipo: 'desejo' },
].map((c) => ({ ...c, ico: im(c.img) }));
const CAT = Object.fromEntries(CATS.map((c) => [c.id, c]));
const TIPOS = { essencial: { nome: 'Essenciais', cor: '#BFE5CD' }, divida: { nome: 'Dívidas e cartão', cor: '#F7C9BA' }, desejo: { nome: 'Desejos', cor: '#F8E0A6' } };

const NIVEIS = [
  { xp: 0, nome: 'Semente', img: 'broto' }, { xp: 100, nome: 'Broto', img: 'broto' }, { xp: 250, nome: 'Poupador', img: 'cofrinho' },
  { xp: 500, nome: 'Organizado', img: 'moedas' }, { xp: 900, nome: 'Estrategista', img: 'bussola' }, { xp: 1400, nome: 'Blindado', img: 'escudo' },
  { xp: 2000, nome: 'Decolando', img: 'foguete' }, { xp: 3000, nome: 'Mestre PouPei', img: 'trofeu' },
].map((n) => ({ ...n, ico: im(n.img) }));

const MEDALHAS = [
  { id: 'primeiro', img: 'alvo', nome: 'Primeiro passo', desc: 'Lançou o 1º gasto' },
  { id: 'tres', img: 'fogo', nome: 'Aquecendo', desc: '3 dias seguidos' },
  { id: 'semana', img: 'estrela', nome: 'Semana de fogo', desc: '7 dias seguidos' },
  { id: 'fixas', img: 'check', nome: 'Contas em dia', desc: 'Todas as fixas do mês' },
  { id: 'saudavel', img: 'saude', nome: 'Saúde em alta', desc: 'Nota 70+ no mês' },
  { id: 'poupador', img: 'cofrinho', nome: 'Poupador', desc: 'Sobrou 20% da renda' },
  { id: 'planilha', img: 'planilha', nome: 'Analista', desc: 'Exportou a planilha' },
  { id: 'cinquenta', img: 'trofeu', nome: 'Disciplina', desc: '50 lançamentos' },
  { id: 'plano', img: 'bussola', nome: 'Estrategista', desc: 'Abriu o plano' },
  { id: 'lembretes', img: 'sino', nome: 'Sempre presente', desc: 'Ativou os lembretes' },
];

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

// ---------- Estado ----------
const CHAVE_BASE = 'cofre-estado-v1';
let USUARIO = null; // { email, nome } vindo do login Google (porteiro do servidor)
const chave = () => (USUARIO?.email ? `${CHAVE_BASE}:${USUARIO.email}` : CHAVE_BASE);
let S = estadoVazio();
let mesAtual = chaveMes(new Date());
let viewAtual = 'inicio';

function estadoVazio() {
  return { perfil: null, lanc: [], apagados: [], xp: 0, medalhas: [], ofensiva: { ultimo: '', dias: 0 }, missoesFeitas: {}, rendaMes: {}, viuPlano: false, perfilEm: '' };
}
function carregar() {
  try {
    let t = localStorage.getItem(chave());
    // Primeira vez logado: aproveita o que já estava salvo neste aparelho antes do login.
    if (!t && USUARIO?.email && localStorage.getItem(CHAVE_BASE)) { t = localStorage.getItem(CHAVE_BASE); localStorage.setItem(chave(), t); localStorage.removeItem(CHAVE_BASE); }
    if (t) return Object.assign(estadoVazio(), JSON.parse(t));
  } catch (e) { /* sem armazenamento */ }
  return estadoVazio();
}
function salvar(semNuvem) {
  try { localStorage.setItem(chave(), JSON.stringify(S)); } catch (e) { /* sem armazenamento */ }
  guardarLembretesParaSW();
  if (!semNuvem) agendarSync();
}
const marcarPerfil = () => { S.perfilEm = new Date().toISOString(); };

// ---------- Nuvem: cada conta Google tem os seus dados no servidor ----------
// O app grava primeiro no aparelho (funciona offline) e manda para o servidor logo depois.
// O servidor junta o que veio de cada aparelho e devolve a versão completa.
const NUVEM = { ultimo: null, timer: null, rodando: false, pendente: false };
function agendarSync(ms = 1200) {
  if (!USUARIO?.email) return;
  clearTimeout(NUVEM.timer); NUVEM.timer = setTimeout(sincronizar, ms);
}
async function pedirApi(metodo, corpo) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch('/api/estado', { method: metodo, credentials: 'same-origin', signal: ctl.signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined });
    if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) return null;
    return await r.json();
  } catch (e) { return null; } finally { clearTimeout(t); }
}
async function sincronizar() {
  if (!USUARIO?.email || !navigator.onLine) return false;
  if (NUVEM.rodando) { NUVEM.pendente = true; return false; }
  NUVEM.rodando = true;
  try {
    const r = S.perfil ? await pedirApi('PUT', { estado: S }) : await pedirApi('GET');
    if (!r) return false;
    if (r.estado) {
      const antes = JSON.stringify([S.lanc.length, S.perfilEm, S.xp]);
      S = Object.assign(estadoVazio(), r.estado);
      salvar(true);
      if (antes !== JSON.stringify([S.lanc.length, S.perfilEm, S.xp]) && !$('#app').hidden) render();
    }
    NUVEM.ultimo = new Date();
    return true;
  } finally {
    NUVEM.rodando = false;
    if (NUVEM.pendente) { NUVEM.pendente = false; agendarSync(300); }
  }
}
window.addEventListener('online', () => agendarSync(200));
document.addEventListener('visibilitychange', () => { if (!document.hidden) agendarSync(200); });

// ---------- Utilidades ----------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const brl = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const brl0 = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const pct = (v) => `${Math.round(v * 100)}%`;
const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hojeISO = () => isoLocal(new Date());
function chaveMes(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
function mesDeChave(k) { const [a, m] = k.split('-').map(Number); return new Date(a, m - 1, 1); }
function somaMes(k, n) { const d = mesDeChave(k); d.setMonth(d.getMonth() + n); return chaveMes(d); }
function nomeMes(k, curto) { const d = mesDeChave(k); const n = MESES[d.getMonth()]; return curto ? n.slice(0, 3) : `${n} ${d.getFullYear()}`; }
function dataFutura(meses) { const d = new Date(); d.setMonth(d.getMonth() + meses); return `${MESES[d.getMonth()]} de ${d.getFullYear()}`; }
function uid() { return Math.random().toString(36).slice(2, 10); }
function lerValor(txt) { const v = parseFloat(String(txt).replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3})/g, '').replace(',', '.')); return isNaN(v) ? 0 : v; }
function semanaChave(d = new Date()) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return isoLocal(x); }
function esc(s) { return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

function contar(el, ate, fmt = brl, dur = 1300) {
  if (!el) return;
  // Garante o valor final mesmo se a aba estiver em segundo plano (sem quadros de animação).
  setTimeout(() => { el.textContent = fmt(ate); }, dur + 150);
  if (document.hidden) { el.textContent = fmt(ate); return; }
  const t0 = performance.now();
  const passo = (t) => {
    const p = Math.min(1, (t - t0) / dur);
    const e = 1 - Math.pow(1 - p, 4);
    el.textContent = fmt(ate * e);
    if (p < 1) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}
const depois = (fn) => requestAnimationFrame(() => requestAnimationFrame(fn));

// ---------- Motor da planilha ----------
function lancMes(k) { return S.lanc.filter((l) => l.data.slice(0, 7) === k); }
function rendaDoMes(k) {
  const base = S.rendaMes[k] ?? S.perfil?.salario ?? 0;
  const extras = lancMes(k).filter((l) => l.tipo === 'renda').reduce((a, l) => a + l.valor, 0);
  return base + extras;
}
function resumo(k) {
  const renda = rendaDoMes(k);
  const gastos = lancMes(k).filter((l) => l.tipo !== 'renda');
  const porCat = Object.fromEntries(CATS.map((c) => [c.id, 0]));
  gastos.forEach((l) => { porCat[l.cat] = (porCat[l.cat] || 0) + l.valor; });
  const total = gastos.reduce((a, l) => a + l.valor, 0);
  const porTipo = { essencial: 0, divida: 0, desejo: 0 };
  CATS.forEach((c) => { porTipo[c.tipo] += porCat[c.id]; });
  const linhas = CATS.map((c) => {
    const teto = renda * c.teto;
    return { ...c, gasto: porCat[c.id], tetoR: teto, uso: teto ? porCat[c.id] / teto : 0, excesso: Math.max(0, porCat[c.id] - teto) };
  });
  const sobra = renda - total;
  const fixasFaltando = CATS.filter((c) => c.fixa && !gastos.some((l) => l.cat === c.id));
  return { k, renda, total, sobra, taxa: renda ? sobra / renda : 0, porCat, porTipo, linhas, gastos, fixasFaltando };
}

function notaSaude(r) {
  if (!r.renda) return 0;
  const pPoup = Math.max(0, Math.min(1, r.taxa / 0.2)) * 40;
  const estouros = r.linhas.filter((l) => l.uso > 1).length;
  const pControle = Math.max(0, 30 - estouros * 8);
  const fixas = CATS.filter((c) => c.fixa).length;
  const pRegistro = ((fixas - r.fixasFaltando.length) / fixas) * 15 + Math.min(15, S.ofensiva.dias * 2.5);
  return Math.round(pPoup + pControle + pRegistro);
}
function selo(n) {
  if (n >= 80) return { txt: 'Excelente', cor: '#2F9461' };
  if (n >= 60) return { txt: 'No caminho', cor: '#4F8FD8' };
  if (n >= 40) return { txt: 'Atenção', cor: '#E3A33A' };
  return { txt: 'Alerta', cor: '#E25B57' };
}

// Plano: onde cortar, quanto sobra e em quanto tempo chega na meta.
// Mês "completo" para o plano: se o mês ainda está em andamento, cada categoria vale
// o maior entre o que já foi lançado e a média dos últimos meses com dados — assim
// a sobra não parece maior só porque as contas do mês ainda não foram lançadas.
function mediaMeses(k, n = 3) {
  const meses = [];
  for (let i = 1; i <= 6 && meses.length < n; i++) {
    const r = resumo(somaMes(k, -i));
    if (r.gastos.length >= 3) meses.push(r);
  }
  const media = Object.fromEntries(CATS.map((c) => [c.id, meses.length ? meses.reduce((a, r) => a + r.porCat[c.id], 0) / meses.length : 0]));
  return { media, qtd: meses.length };
}
function resumoPlano(k) {
  const r = resumo(k);
  const emAndamento = k >= chaveMes(new Date());
  const { media, qtd } = mediaMeses(k);
  if (!emAndamento || !qtd) return { ...r, estimado: false, mesesBase: 0 };
  const porCat = Object.fromEntries(CATS.map((c) => [c.id, Math.max(r.porCat[c.id], media[c.id])]));
  const total = Object.values(porCat).reduce((a, v) => a + v, 0);
  const porTipo = { essencial: 0, divida: 0, desejo: 0 };
  CATS.forEach((c) => { porTipo[c.tipo] += porCat[c.id]; });
  const linhas = CATS.map((c) => { const teto = r.renda * c.teto; return { ...c, gasto: porCat[c.id], tetoR: teto, uso: teto ? porCat[c.id] / teto : 0, excesso: Math.max(0, porCat[c.id] - teto) }; });
  const sobra = r.renda - total;
  return { ...r, porCat, total, porTipo, linhas, sobra, taxa: r.renda ? sobra / r.renda : 0, estimado: total > r.total + 1, mesesBase: qtd };
}

// Plano: onde cortar, quanto sobra e em quanto tempo chega na meta.
function plano(k) {
  const r = resumoPlano(k);
  const cortes = [];
  r.linhas.forEach((l) => {
    if (l.excesso > 0) cortes.push({ cat: l, valor: l.excesso, motivo: `Passou ${pct(l.uso - 1)} do teto de ${pct(l.teto)} da renda. Volte para ${brl0(l.tetoR)}.` });
  });
  r.linhas.filter((l) => l.tipo === 'desejo' && l.gasto > 0 && l.excesso === 0).forEach((l) => {
    cortes.push({ cat: l, valor: l.gasto * 0.15, motivo: 'Dentro do teto, mas cortar 15% acelera o plano sem doer.' });
  });
  const cartao = r.linhas.find((l) => l.id === 'cartao');
  if (cartao.gasto > 0 && cartao.excesso === 0) cortes.push({ cat: cartao, valor: cartao.gasto * 0.1, motivo: 'Pague a fatura inteira (sem rotativo) e reduza 10% das compras no crédito.' });
  cortes.sort((a, b) => b.valor - a.valor);
  const economia = cortes.reduce((a, c) => a + c.valor, 0);
  // Reserva = 6 meses do que é essencial (moradia, contas, mercado, transporte, saúde, educação).
  // Cartão e desejos ficam fora: numa emergência eles são cortados. Sem dados, usa 50% da renda.
  const essenciaisMes = r.porTipo.essencial > 0 ? r.porTipo.essencial : r.renda * 0.5;
  const reserva = essenciaisMes * 6;
  const metaNome = S.perfil?.meta?.nome || 'Reserva de emergência';
  const metaPropria = metaNome !== 'Reserva de emergência';
  const metaValor = S.perfil?.meta?.valor || 0;
  // Meta própria vem DEPOIS da reserva: o alvo da etapa 4 é reserva + valor da meta.
  const alvoFinal = metaPropria ? reserva + (metaValor || reserva * 0.5) : Math.max(metaValor, reserva * 1.5);
  const meta = alvoFinal;
  const sobraAtual = Math.max(0, r.sobra);
  const sobraPlano = Math.max(0, r.sobra + economia);
  const guardado = S.perfil?.guardado || 0;
  const mesesAte = (alvo, ritmo) => (alvo <= guardado ? 0 : ritmo > 0 ? Math.ceil((alvo - guardado) / ritmo) : Infinity);
  const etapas = [
    { t: 'Estancar os vazamentos', alvo: 0, meses: 1, p: `Aplicar os cortes abaixo e liberar ${brl0(economia)} por mês.` },
    { t: 'Mini-reserva: 1 mês de contas', alvo: essenciaisMes, p: `Guardar ${brl0(essenciaisMes)} para imprevistos pequenos.` },
    { t: 'Reserva de emergência (6 meses)', alvo: reserva, p: `Chegar a ${brl0(reserva)}: 6 meses de contas essenciais. Você fica protegido de verdade.` },
    { t: metaPropria ? metaNome : 'Começar a investir', alvo: alvoFinal, p: metaPropria ? `Com a reserva pronta, juntar ${brl0(alvoFinal - reserva)} para ${metaNome.toLowerCase()}.` : `Passar de ${brl0(alvoFinal)} guardados e investir o que sobrar todo mês.` },
  ];
  etapas.forEach((e, i) => { if (i > 0) e.meses = mesesAte(e.alvo, sobraPlano); e.prog = e.alvo ? Math.min(1, guardado / e.alvo) : (economia > 0 ? 0 : 1); });
  return { r, cortes, economia, reserva, meta, sobraAtual, sobraPlano, guardado, etapas, essenciaisMes };
}

// ---------- Gamificação ----------
function nivel(xp = S.xp) {
  let i = 0; NIVEIS.forEach((n, j) => { if (xp >= n.xp) i = j; });
  const prox = NIVEIS[i + 1];
  return { ...NIVEIS[i], i, prox, prog: prox ? (xp - NIVEIS[i].xp) / (prox.xp - NIVEIS[i].xp) : 1 };
}
function ganharXP(n, motivo) {
  const antes = nivel().i;
  S.xp += n;
  toast(`<b>+${n} XP</b> ${motivo}`, 'estrela');
  const depoisN = nivel();
  if (depoisN.i > antes) {
    setTimeout(() => { confete(); toast(`Subiu para o nível <b>${depoisN.nome}</b>!`, depoisN.img); }, 500);
  }
  atualizarTopo();
}
function darMedalha(id) {
  if (S.medalhas.includes(id)) return;
  S.medalhas.push(id);
  const m = MEDALHAS.find((x) => x.id === id);
  setTimeout(() => { confete(80); toast(`Medalha nova: <b>${m.nome}</b>`, m.img); }, 900);
}
function registrarOfensiva() {
  const hoje = hojeISO();
  if (S.ofensiva.ultimo === hoje) return false;
  const ontem = new Date(); ontem.setDate(ontem.getDate() - 1);
  S.ofensiva.dias = S.ofensiva.ultimo === isoLocal(ontem) ? S.ofensiva.dias + 1 : 1;
  S.ofensiva.ultimo = hoje;
  return true;
}
function missoes() {
  const sem = semanaChave();
  const daSemana = S.lanc.filter((l) => !l.demo && l.criado && semanaChave(new Date(l.criado)) === sem);
  const r = resumo(chaveMes(new Date()));
  const fixas = CATS.filter((c) => c.fixa);
  const lazerOk = r.linhas.find((l) => l.id === 'lazer').uso <= 1 && r.gastos.length >= 3;
  return [
    { id: 'lancar5', ico: 'planilha', nome: 'Lance 5 gastos esta semana', xp: 50, atual: Math.min(5, daSemana.length), alvo: 5 },
    { id: 'fixas', ico: 'calendario', nome: 'Registre todas as contas fixas do mês', xp: 80, atual: fixas.length - r.fixasFaltando.length, alvo: fixas.length, desc: r.fixasFaltando.length ? `Faltam: ${r.fixasFaltando.map((c) => c.nome).join(', ')}` : '' },
    { id: 'nota', ico: 'check', nome: 'Escreva uma observação em um gasto', xp: 20, atual: daSemana.some((l) => l.obs) ? 1 : 0, alvo: 1 },
    { id: 'lazer', ico: 'festa', nome: 'Mantenha Lazer dentro do teto', xp: 60, atual: lazerOk ? 1 : 0, alvo: 1, desc: 'Com pelo menos 3 lançamentos no mês' },
    { id: 'ofensiva3', ico: 'fogo', nome: 'Abra e lance 3 dias seguidos', xp: 40, atual: Math.min(3, S.ofensiva.dias), alvo: 3 },
  ].map((m) => ({ ...m, chave: `${sem}:${m.id}`, ok: m.atual >= m.alvo }));
}
function conferirConquistas() {
  missoes().forEach((m) => {
    if (m.ok && !S.missoesFeitas[m.chave]) { S.missoesFeitas[m.chave] = true; setTimeout(() => ganharXP(m.xp, `missão: ${m.nome}`), 700); }
  });
  const r = resumo(chaveMes(new Date()));
  const gastos = S.lanc.filter((l) => l.tipo !== 'renda');
  if (gastos.length >= 1) darMedalha('primeiro');
  if (gastos.length >= 50) darMedalha('cinquenta');
  if (S.ofensiva.dias >= 3) darMedalha('tres');
  if (S.ofensiva.dias >= 7) darMedalha('semana');
  if (!r.fixasFaltando.length) darMedalha('fixas');
  if (r.gastos.length >= 5 && notaSaude(r) >= 70) darMedalha('saudavel');
  if (r.gastos.length >= 5 && r.taxa >= 0.2) darMedalha('poupador');
  salvar();
}

// ---------- Lembretes ----------
function lembretes() {
  const out = [];
  const k = chaveMes(new Date());
  const r = resumo(k);
  if (r.fixasFaltando.length) out.push({ ico: 'planilha', t: 'Contas fixas pendentes', p: `Ainda falta lançar: ${r.fixasFaltando.map((c) => c.nome).join(', ')}.`, acao: () => abrirLancar(r.fixasFaltando[0].id) });
  if (S.ofensiva.ultimo !== hojeISO()) out.push({ ico: 'fogo', t: S.ofensiva.dias ? `Não perca sua sequência de ${S.ofensiva.dias} dia(s)` : 'Comece sua sequência hoje', p: 'Registre os gastos de hoje — leva 10 segundos.', acao: () => abrirLancar() });
  r.linhas.filter((l) => l.uso > 1).slice(0, 2).forEach((l) => out.push({ ico: l.img, t: `${l.nome} passou do teto`, p: `${brl0(l.gasto)} de ${brl0(l.tetoR)} sugeridos. Veja o plano.`, acao: () => ir('plano') }));
  r.linhas.filter((l) => l.uso > 0.8 && l.uso <= 1).slice(0, 2).forEach((l) => out.push({ ico: l.img, t: `${l.nome} perto do limite`, p: `Já usou ${pct(l.uso)} do teto do mês.`, acao: () => ir('fluxo') }));
  const pd = S.perfil?.diaPagamento;
  if (pd) {
    const dia = new Date().getDate();
    const faltam = (pd - dia + 31) % 31;
    if (faltam <= 2) out.push({ ico: 'dinheiro', t: faltam === 0 ? 'Hoje é dia de pagamento!' : `Pagamento em ${faltam} dia(s)`, p: 'Separe primeiro a parte da reserva, antes de gastar.', acao: () => ir('plano') });
  }
  const m = missoes().filter((x) => !x.ok);
  if (m.length) out.push({ ico: 'alvo', t: `${m.length} missão(ões) da semana abertas`, p: m[0].nome, acao: () => ir('conquistas') });
  return out;
}
async function guardarLembretesParaSW() {
  if (!('caches' in window) || !S.perfil) return;
  try {
    const c = await caches.open('cofre-dados');
    const ant = await c.match('./__lembretes');
    const velho = ant ? await ant.json() : {};
    const dados = { itens: lembretes().map((l) => l.t), avisadoEm: velho.avisadoEm || '' };
    await c.put('./__lembretes', new Response(JSON.stringify(dados), { headers: { 'Content-Type': 'application/json' } }));
  } catch (e) { /* cache indisponível */ }
}

// ---------- Toast e confete ----------
function toast(html, img) {
  const t = document.createElement('div');
  t.className = 'toast'; t.innerHTML = (img ? im(img, '') : '') + `<span>${html}</span>`;
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), 3600);
}
function confete(qtd = 140) {
  const cv = $('#confete'); const ctx = cv.getContext('2d');
  cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio;
  ctx.scale(devicePixelRatio, devicePixelRatio);
  const cores = ['#5DBB86', '#F4A784', '#F5C451', '#6FA3E3', '#EE7470'];
  const ps = Array.from({ length: qtd }, () => ({ x: innerWidth / 2, y: innerHeight * 0.35, vx: (Math.random() - 0.5) * 16, vy: Math.random() * -14 - 4, r: Math.random() * 6 + 4, c: cores[(Math.random() * cores.length) | 0], a: Math.random() * 6, va: (Math.random() - 0.5) * 0.3 }));
  let f = 0;
  (function quadro() {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ps.forEach((p) => { p.vy += 0.38; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); ctx.restore(); });
    if (++f < 150) requestAnimationFrame(quadro); else ctx.clearRect(0, 0, innerWidth, innerHeight);
  })();
}

// ---------- Componentes gráficos (SVG) ----------
function gauge(n) {
  const s = selo(n); const L = 251.3;
  return `<svg class="gauge" viewBox="0 0 200 120"><path d="M20 105 A80 80 0 0 1 180 105" fill="none" stroke="rgba(28,34,48,.07)" stroke-width="16" stroke-linecap="round"/>
    <path d="M20 105 A80 80 0 0 1 180 105" fill="none" stroke="${s.cor}" stroke-width="16" stroke-linecap="round" stroke-dasharray="${L}" stroke-dashoffset="${L}" data-alvo="${L * (1 - n / 100)}"/></svg>`;
}
function rosca(itens, total) {
  const R = 64, C = 2 * Math.PI * R; let acum = 0;
  const fatias = itens.map((it) => {
    const f = total ? it.v / total : 0; const len = Math.max(0, f * C - 2.5);
    const s = `<circle class="fatia" cx="85" cy="85" r="${R}" fill="none" stroke="${it.cor}" stroke-width="28" stroke-dasharray="0 ${C}" data-da="${len} ${C - len}" stroke-dashoffset="${-acum * C}"><title>${esc(it.nome)}: ${brl(it.v)}</title></circle>`;
    acum += f; return s;
  }).join('');
  return `<svg viewBox="0 0 170 170"><circle cx="85" cy="85" r="${R}" fill="none" stroke="rgba(28,34,48,.05)" stroke-width="28"/>${fatias}</svg>`;
}
function animarGraficos(raiz = document) {
  depois(() => {
    $$('[data-alvo]', raiz).forEach((el) => el.setAttribute('stroke-dashoffset', el.dataset.alvo));
    $$('[data-da]', raiz).forEach((el) => el.setAttribute('stroke-dasharray', el.dataset.da));
    $$('[data-w]', raiz).forEach((el) => { el.style.width = el.dataset.w; });
    $$('[data-h]', raiz).forEach((el) => { el.style.height = el.dataset.h; });
    $$('[data-conta]', raiz).forEach((el) => contar(el, parseFloat(el.dataset.conta), el.dataset.fmt === 'pct' ? (v) => `${Math.round(v)}%` : el.dataset.fmt === 'int' ? (v) => Math.round(v) : el.dataset.fmt === 'brl0' ? brl0 : brl));
    $$('.fluxo svg, .fluxo-destinos', raiz).forEach((el) => el.classList.add('vivo'));
  });
}
function corUso(l) { return l.uso > 1 ? '#EE7470' : l.uso > 0.8 ? '#F5C451' : '#5DBB86'; }
function barraCat(l) {
  const uso = Math.min(l.uso, 1.35); const larg = (uso / 1.35) * 100; const tetoPos = (1 / 1.35) * 100;
  return `<div class="barra-linha">${tile(l.img, '', 'p')}<div><div class="barra-topo"><span>${l.nome}</span><span>${brl0(l.gasto)} / ${brl0(l.tetoR)} <b style="color:${corUso(l)}">${pct(l.uso)}</b></span></div>
    <div class="barra ${l.uso > 1 ? 'estourou' : ''}"><i data-w="${larg}%" style="background:${corUso(l)}"></i><span class="teto" style="left:${tetoPos}%" title="Teto sugerido"></span></div></div></div>`;
}
// Ícones vivos: o desenho muda conforme o número que representa.
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
function icoRenda(renda, maxRenda) {
  const f = maxRenda ? lim(renda / maxRenda, 0, 1) : 1;
  const maços = renda > 0 ? Math.max(1, Math.round(f * 3)) : 0;
  const esc = 0.62 + 0.38 * f;
  return `<div class="ico-vivo" title="Quanto maior a renda, maior o maço">${Array.from({ length: maços }, (_, i) => `<img src="${I3D('dinheiro')}" alt="" style="--i:${i};--esc:${esc}" class="maco">`).join('')}</div>`;
}
function icoGastos(gastos, renda) {
  const f = renda ? gastos / renda : 0;
  const esc = 0.6 + 0.45 * lim(f, 0, 1);
  return `<div class="ico-vivo ${f > 1 ? 'estoura' : f > 0.85 ? 'pesada' : ''}" title="A carteira esvazia conforme os gastos se aproximam da renda"><img src="${I3D('carteira')}" alt="" class="carteira" style="--esc:${esc}"></div>`;
}
function icoSobra(sobra, renda) {
  const taxa = renda ? sobra / renda : 0;
  if (sobra <= 0) return `<div class="ico-vivo vazio-moedas" title="Sem sobra este mês"><img src="${I3D('moedas')}" alt="" class="cinza"></div>`;
  const n = lim(Math.round(taxa * 40), 1, 15); // 20% de sobra = 8 moedas
  const pilhas = [[], [], []];
  for (let i = 0; i < n; i++) pilhas[Math.floor(i / 5)].push(i); // enche uma pilha de 5 antes da próxima
  return `<div class="ico-vivo pilhas" title="Cada moeda = 2,5% da renda guardada">${pilhas.filter((p) => p.length).map((p, j) => `<div class="pilha" style="--j:${j}">${p.map((i, k) => `<i class="moeda" style="--k:${k};--d:${i * 0.07}s"></i>`).join('')}</div>`).join('')}</div>`;
}
function icoSequencia(dias) {
  const chamas = lim(dias, 0, 7);
  return `<div class="ico-vivo seq" title="Uma chama por dia seguido lançando"><img src="${I3D('calendario')}" alt="" class="cal">${chamas ? `<div class="chamas">${Array.from({ length: chamas }, (_, i) => `<img src="${I3D('fogo')}" alt="" style="--i:${i}">`).join('')}</div>` : ''}</div>`;
}

function stat(img, tom, rotulo, valor, sub, fmt = 'brl0') {
  return `<section class="card c3 stat ${tom}">${img.startsWith('<') ? img : im(img, '')}<div><span>${rotulo}</span><b ${typeof valor === 'number' ? `data-conta="${valor}" data-fmt="${fmt}"` : ''}>${typeof valor === 'number' ? 'R$ 0' : valor}</b><small>${sub}</small></div></section>`;
}

// ---------- Telas ----------
const VIEWS = {
  inicio() {
    const r = resumo(mesAtual); const n = notaSaude(r); const s = selo(n); const nv = nivel();
    const top = r.linhas.filter((l) => l.gasto > 0).sort((a, b) => b.gasto - a.gasto);
    const ord = r.linhas.filter((l) => l.gasto > 0).sort((a, b) => b.uso - a.uso);
    const recentes = r.gastos.slice().sort((a, b) => (b.data + b.criado).localeCompare(a.data + a.criado)).slice(0, 4);
    const ant = resumo(somaMes(mesAtual, -1));
    const varia = (a, b) => (b ? `${a >= b ? '↑' : '↓'} ${Math.abs(Math.round((a / b - 1) * 100))}% vs. mês anterior` : 'primeiro mês registrado');
    const hist = Array.from({ length: 6 }, (_, i) => resumo(somaMes(mesAtual, i - 5))).map((h) => (h.gastos.length ? h : { ...h, renda: 0 }));
    const maxH = Math.max(1, ...hist.map((h) => Math.max(h.renda, h.total)));
    const ms = missoes().slice(0, 3);
    return `<div class="grid">
      <section class="card c12 convite" id="convite" hidden>
        <div class="convite-ilu">${im('sino', 'flutua')}</div>
        <div><b>Quer um empurrãozinho?</b><p class="mut">Um lembrete gentil por dia, na hora que você escolher, para manter a sequência acesa. Vale <b class="alerta">+20 XP</b>.</p></div>
        <div class="botoes"><button class="btn" id="conviteSim">Quero lembretes</button><button class="btn sec" id="conviteNao">Agora não</button></div>
      </section>
      <section class="card c12 treinador" id="treinador" hidden>
        <img src="/icons/logo.webp" alt="" class="tr-porco">
        <div class="tr-bolha"><small id="trRotulo">Próximo passo</small><b id="trTexto"></b></div>
        <button class="btn mini" id="trBtn">Fazer agora</button>
      </section>
      <section class="card c12 banner">
        <div class="banner-txt">
          <h2>${r.sobra >= 0 ? 'Pequenas escolhas hoje constroem grandes conquistas.' : 'Este mês saiu mais do que entrou. Vamos ajustar juntos.'}</h2>
          <p class="mut">${r.gastos.length ? `Sobram <b class="${r.sobra < 0 ? 'neg' : 'pos'}">${brl0(r.sobra)}</b> em ${nomeMes(mesAtual)}. Siga o plano e veja onde dá para economizar.` : 'Lance seus gastos do mês e o painel mostra para onde o dinheiro está indo.'}</p>
          <div class="botoes"><button class="btn" data-go="plano">Ver meu plano →</button><button class="btn sec" data-acao="lancar">${im('dinheiro', '')}Lançar gasto</button></div>
        </div>
        <div class="banner-ilu"><img src="/icons/heroi.webp" alt=""></div>
      </section>
      ${stat(icoRenda(r.renda, Math.max(r.renda, ...hist.map((h) => h.renda))), 'menta', 'Renda', r.renda, varia(r.renda, ant.renda))}
      ${stat(icoGastos(r.total, r.renda), 'pessego', 'Gastos', r.total, varia(r.total, ant.total))}
      ${stat(icoSobra(r.sobra, r.renda), 'gelo', 'Sobra', r.sobra, r.renda ? `${pct(Math.max(0, r.taxa))} da renda` : '')}
      ${stat(icoSequencia(S.ofensiva.dias), 'lavanda', 'Sequência', `${S.ofensiva.dias} ${S.ofensiva.dias === 1 ? 'dia' : 'dias'}`, S.ofensiva.dias ? 'Você está no caminho certo!' : 'Lance hoje para começar')}
      <section class="card c4"><h2>Para onde foi o dinheiro <span class="pilula">Este mês</span></h2>
        ${top.length ? `<div class="rosca-wrap"><div class="rosca">${rosca(top.map((l) => ({ v: l.gasto, cor: l.cor, nome: l.nome })), r.total)}<div class="rosca-centro"><div><b>${brl0(r.total)}</b><span>gastos</span></div></div></div>
        <div class="legenda">${top.slice(0, 6).map((l) => `<div><i style="background:${l.cor}"></i><span>${l.nome}</span><b>${pct(l.gasto / r.total)}</b></div>`).join('')}</div></div>` : vazio('carteira', 'Lance seus primeiros gastos para ver a rosca girar.')}
      </section>
      <section class="card c4"><h2>Últimos meses <span class="pilula">6 meses</span></h2>
        <div class="hist">${hist.map((h) => `<div class="hist-col"><div class="hist-barras"><i data-h="${(h.renda / maxH) * 100}%" style="background:#5DBB86" title="Renda ${brl0(h.renda)}"></i><i data-h="${(h.total / maxH) * 100}%" style="background:#F4A784" title="Gastos ${brl0(h.total)}"></i></div><span>${nomeMes(h.k, true)}</span></div>`).join('')}</div>
        <div class="legenda" style="display:flex;gap:18px;justify-content:center;margin-top:12px"><div style="display:flex;gap:8px"><i style="background:#5DBB86"></i>Renda</div><div style="display:flex;gap:8px"><i style="background:#F4A784"></i>Gastos</div></div>
      </section>
      <section class="card c4 compacto"><h2>Últimos lançamentos <button class="btn sec mini" data-go="planilha">Ver todos</button></h2>
        ${recentes.length ? `<div class="lista">${recentes.map(itemLanc).join('')}</div>` : vazio('planilha', 'Nada lançado neste mês ainda.')}
      </section>
      <section class="card c8"><h2>Gargalos <small>quanto cada categoria usou do teto</small></h2>
        ${ord.length ? `<div class="barras">${ord.slice(0, 5).map(barraCat).join('')}</div>` : vazio('alvo', 'Os gargalos aparecem aqui assim que você lançar.')}
      </section>
      <section class="card c4 saude"><h2 style="width:100%">Saúde financeira <small>0 a 100</small></h2>
        ${gauge(n)}<div class="gauge-num" data-conta="${n}" data-fmt="int">0</div>
        <span class="selo" style="background:${s.cor}1f;color:${s.cor}">${s.txt}</span>
        <p class="mut">${n >= 60 ? 'Bom ritmo. Continue lançando para a nota subir.' : 'Lance as contas e siga os cortes do plano para subir a nota.'}</p>
      </section>
      <section class="card c12"><h2>Missões da semana <button class="btn sec mini" data-go="conquistas">Ver jornada</button></h2>
        <div class="missoes-linha">${ms.map((m) => `<div class="missao-mini ${m.ok ? 'ok' : ''}">${tile(m.ok ? 'check' : m.ico, '', 'p')}<div><b>${m.nome}</b><div class="barra"><i data-w="${(m.atual / m.alvo) * 100}%" style="background:${m.ok ? '#5DBB86' : '#F4A784'}"></i></div></div><span>${m.atual}/${m.alvo}</span></div>`).join('')}</div>
      </section>
    </div>`;
  },

  fluxo() {
    const r = resumo(mesAtual);
    const destinos = [
      ...Object.entries(r.porTipo).filter(([, v]) => v > 0).map(([t, v]) => ({ nome: TIPOS[t].nome, v, cor: TIPOS[t].cor })),
      { nome: r.sobra >= 0 ? 'Sobra' : 'Faltou', v: Math.abs(r.sobra), cor: r.sobra >= 0 ? '#BBD7F4' : '#F6B3B1' },
    ].filter((d) => d.v > 0);
    const totalD = destinos.reduce((a, d) => a + d.v, 0) || 1;
    let y = 0;
    const H = 300;
    const caminhos = destinos.map((d, i) => {
      const h = Math.max(30, (d.v / totalD) * (H - destinos.length * 8));
      const meio = y + h / 2; y += h + 8;
      const origem = ((i + 0.5) / destinos.length) * H;
      return `<path d="M0 ${origem} C 44 ${origem}, 36 ${meio}, 80 ${meio}" stroke="${d.cor}" stroke-width="${Math.max(8, (d.v / totalD) * 70)}" fill="none" style="transition-delay:${i * 0.12}s"/>`;
    }).join('');
    const hist = Array.from({ length: 6 }, (_, i) => resumo(somaMes(mesAtual, i - 5))).map((h) => (h.gastos.length ? h : { ...h, renda: 0 }));
    const maxH = Math.max(1, ...hist.map((h) => Math.max(h.renda, h.total)));
    return `<div class="grid">
      <section class="card c12"><h2>Fluxo do dinheiro <span class="pilula">${nomeMes(mesAtual)}</span></h2>
        ${r.renda ? `<div class="fluxo"><div class="fluxo-fonte">${im('dinheiro', 'i3d grande-ico')}<span style="opacity:.8;font-size:13px;font-weight:700">Renda do mês</span><b>${brl0(r.renda)}</b></div>
          <svg viewBox="0 0 80 ${H}" preserveAspectRatio="none">${caminhos}</svg>
          <div class="fluxo-destinos">${destinos.map((d, i) => `<div style="flex:${Math.max(0.12, d.v / totalD)};background:${d.cor};transition-delay:${0.2 + i * 0.12}s"><span>${d.nome}</span><span>${brl0(d.v)} · ${pct(d.v / (r.renda || 1))}</span></div>`).join('')}</div></div>
          <p class="mut" style="margin-top:16px">Regra de referência: até <b>50%</b> em essenciais, até <b>30%</b> em desejos e dívidas, pelo menos <b>20%</b> guardado.</p>` : vazio('dinheiro', 'Informe sua renda nos ajustes.')}
      </section>
      <section class="card c7"><h2>Cada categoria contra o teto <small>a marca escura é o limite</small></h2>
        <div class="barras">${r.linhas.map(barraCat).join('')}</div></section>
      <section class="card c5"><h2>Últimos 6 meses <small>renda e gastos</small></h2>
        <div class="hist">${hist.map((h) => `<div class="hist-col"><div class="hist-barras"><i data-h="${(h.renda / maxH) * 100}%" style="background:#5DBB86" title="Renda ${brl0(h.renda)}"></i><i data-h="${(h.total / maxH) * 100}%" style="background:#F4A784" title="Gastos ${brl0(h.total)}"></i></div><span>${nomeMes(h.k, true)}</span></div>`).join('')}</div>
        <p class="mut" style="margin-top:14px">Quanto mais meses lançados, melhor o sistema enxerga o seu padrão.</p></section>
    </div>`;
  },

  plano() {
    if (!S.viuPlano) { S.viuPlano = true; darMedalha('plano'); salvar(); }
    const P = plano(mesAtual);
    const meses = 24;
    const serie = (ritmo) => Array.from({ length: meses + 1 }, (_, i) => P.guardado + ritmo * i);
    const a = serie(P.sobraAtual); const b = serie(P.sobraPlano);
    const maxY = Math.max(P.meta * 1.1, ...b, 1);
    const W = 600, H = 220;
    const px = (i) => (i / meses) * W; const py = (v) => H - (v / maxY) * H;
    const path = (s) => s.map((v, i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)} ${py(v).toFixed(1)}`).join(' ');
    const len = (s) => s.reduce((acc, v, i) => i ? acc + Math.hypot(px(i) - px(i - 1), py(v) - py(s[i - 1])) : 0, 0);
    const fase = P.etapas.findIndex((e) => e.prog < 1);
    const imgsEtapa = ['alvo', 'cofrinho', 'escudo', 'trofeu'];
    return `<div class="grid">
      <section class="card c12 banner" style="min-height:0">
        <div class="banner-txt">
          <span class="rotulo">Seu plano de economia</span>
          <h2>Libere <span class="pos" data-conta="${P.economia}" data-fmt="brl0">R$ 0</span> por mês</h2>
          <p class="mut">${P.r.estimado ? `Contando as contas que ainda faltam lançar (média dos últimos ${P.r.mesesBase} meses), sobram ` : 'Hoje sobram '}<b>${brl0(P.sobraAtual)}</b>. Com o plano, <b class="pos">${brl0(P.sobraPlano)}</b>. ${isFinite(P.etapas[2].meses) ? `Reserva completa em <b>${P.etapas[2].meses} meses</b> (${dataFutura(P.etapas[2].meses)}).` : 'Primeiro precisamos fazer sobrar dinheiro — comece pelos cortes.'}</p>
          <div class="campo" style="max-width:300px;margin:0"><label>Quanto você já tem guardado?</label><input id="guardadoInp" inputmode="decimal" value="${P.guardado ? brl(P.guardado) : ''}" placeholder="R$ 0,00"></div>
        </div>
        <div class="banner-ilu plano-ilu">${im('bussola', 'flutua')}</div>
      </section>
      <section class="card c7 proj"><h2>Projeção de 24 meses <small><span style="color:#8C95A3">● hoje</span> &nbsp; <span style="color:#2F9461">● com o plano</span></small></h2>
        <svg viewBox="0 0 ${W} ${H + 24}" preserveAspectRatio="none">
          <defs><linearGradient id="gp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5DBB86" stop-opacity=".35"/><stop offset="1" stop-color="#5DBB86" stop-opacity="0"/></linearGradient></defs>
          ${[0.25, 0.5, 0.75, 1].map((f) => `<line x1="0" x2="${W}" y1="${H - f * H}" y2="${H - f * H}" stroke="rgba(28,34,48,.06)"/>`).join('')}
          <line x1="0" x2="${W}" y1="${py(P.meta)}" y2="${py(P.meta)}" stroke="#E3A33A" stroke-dasharray="6 6"/>
          <text x="4" y="${py(P.meta) - 8}" style="fill:#B37A17">${esc(S.perfil?.meta?.nome || 'Meta')} · ${brl0(P.meta)}</text>
          <path class="area" d="${path(b)} L${W} ${H} L0 ${H} Z" fill="url(#gp)"/>
          <path class="linha desenha" d="${path(a)}" stroke="#AAB2BE" style="--len:${len(a)}"/>
          <path class="linha desenha" d="${path(b)}" stroke="#2F9461" style="--len:${len(b)}"/>
          ${[0, 6, 12, 18, 24].map((i) => `<text x="${Math.min(px(i), W - 48)}" y="${H + 18}">${i ? `${i} meses` : 'hoje'}</text>`).join('')}
        </svg></section>
      <section class="card c5"><h2>Onde cortar <small>maior impacto primeiro</small></h2>
        ${P.cortes.length ? P.cortes.slice(0, 6).map((c) => `<div class="corte">${tile(c.cat.img, '', 'p')}<div><b>${c.cat.nome}</b><p>${c.motivo}</p></div><span class="valor">+${brl0(c.valor)}</span></div>`).join('')
          : vazio('estrela', P.r.gastos.length ? 'Seus gastos estão equilibrados. Foque em guardar a sobra.' : 'Lance seus gastos para o plano encontrar onde economizar.')}
      </section>
      <section class="card c12"><h2>Linha do tempo <small>prazos calculados pelo seu ritmo</small></h2>
        <div class="timeline">${P.etapas.map((e, i) => `<div class="etapa ${e.prog >= 1 && i > 0 ? 'feita' : ''} ${i === Math.max(0, fase) ? 'agora' : ''}" data-n="${i + 1}" style="animation-delay:${i * 0.12}s">
          <div class="etapa-corpo">${tile(imgsEtapa[i], '', '')}<div style="flex:1;min-width:0"><h3>${e.t}<small>${i === 0 ? 'este mês' : isFinite(e.meses) ? (e.meses === 0 ? 'concluído' : `${e.meses} meses · ${dataFutura(e.meses)}`) : 'defina uma sobra'}</small></h3><p>${e.p}</p>
          ${i > 0 ? `<div class="barra"><i data-w="${e.prog * 100}%" style="background:#5DBB86"></i></div>` : ''}</div></div></div>`).join('')}</div>
      </section>
    </div>`;
  },

  conquistas() {
    const nv = nivel(); const ms = missoes();
    return `<div class="grid">
      <section class="card c5 nivel-card stat-like"><h2>Seu nível <small>${S.xp} XP no total</small></h2>${blocoNivel(nv)}
        <p class="mut">Ganhe XP lançando gastos (+10), mantendo a sequência (+15 por dia) e completando missões.</p>
        <h2 style="margin:10px 0 0">Sequência <small>${S.ofensiva.dias} ${S.ofensiva.dias === 1 ? 'dia' : 'dias'}</small></h2><div class="ofensiva">${ofensivaSemana()}</div>
      </section>
      <section class="card c7"><h2>Missões da semana <small>renovam toda segunda</small></h2>
        <div class="missoes">${ms.map((m) => `<div class="missao ${m.ok ? 'ok' : ''}">${tile(m.ok ? 'check' : m.ico, '', '')}
          <div><b>${m.nome}</b>${m.desc ? `<p>${esc(m.desc)}</p>` : ''}<div class="barra"><i data-w="${(m.atual / m.alvo) * 100}%" style="background:${m.ok ? '#5DBB86' : '#F4A784'}"></i></div></div>
          <span class="xp">${m.ok ? 'feito' : `+${m.xp} XP`}<br><small style="color:var(--tinta3)">${m.atual}/${m.alvo}</small></span></div>`).join('')}</div>
      </section>
      <section class="card c12"><h2>Medalhas <small>${S.medalhas.length} de ${MEDALHAS.length}</small></h2>
        <div class="medalhas">${MEDALHAS.map((m) => `<div class="medalha ${S.medalhas.includes(m.id) ? '' : 'bloq'}">${im(m.img, '')}<b>${m.nome}</b><span>${m.desc}</span></div>`).join('')}</div>
      </section>
      <section class="card c12"><h2>Trilha de níveis</h2>
        <div class="medalhas">${NIVEIS.map((n, i) => `<div class="medalha ${i <= nv.i ? '' : 'bloq'}">${im(n.img, '')}<b>${n.nome}</b><span>${n.xp} XP</span></div>`).join('')}</div>
      </section>
    </div>`;
  },

  planilha() {
    const aba = VIEWS._aba || 'lanc';
    const r = resumo(mesAtual);
    let tabela = '';
    if (aba === 'lanc') {
      const ls = lancMes(mesAtual).sort((a, b) => a.data.localeCompare(b.data));
      tabela = `<thead><tr><th class="n"></th><th>A</th><th>B</th><th>C</th><th>D</th><th>E</th><th></th></tr></thead><tbody>
        <tr class="cab"><td class="n">1</td><td>Data</td><td>Categoria</td><td>Tipo</td><td>Valor</td><td>Observação</td><td></td></tr>
        ${ls.map((l, i) => `<tr><td class="n">${i + 2}</td><td>${l.data.split('-').reverse().join('/')}</td><td>${l.tipo === 'renda' ? `${im('dinheiro')} Renda extra` : `${CAT[l.cat].ico} ${CAT[l.cat].nome}`}</td><td>${l.tipo === 'renda' ? 'Renda' : TIPOS[CAT[l.cat].tipo].nome}</td><td class="num ${l.tipo === 'renda' ? 'pos' : ''}">${brl(l.valor)}</td><td>${esc(l.obs || '')}</td><td><button class="apagar" data-apagar="${l.id}" title="Apagar">✕</button></td></tr>`).join('')}
        <tr class="tot"><td class="n">${ls.length + 2}</td><td colspan="3">Total de gastos</td><td class="num f" data-f="=SOMASES(D2:D${ls.length + 1};C2:C${ls.length + 1};&quot;&lt;&gt;Renda&quot;)">${brl(r.total)}</td><td colspan="2"></td></tr></tbody>`;
    } else if (aba === 'resumo') {
      tabela = `<thead><tr><th class="n"></th><th>A</th><th>B</th><th>C</th><th>D</th><th>E</th><th>F</th></tr></thead><tbody>
        <tr class="cab"><td class="n">1</td><td>Categoria</td><td>Gasto</td><td>Teto %</td><td>Teto R$</td><td>Diferença</td><td>Uso</td></tr>
        ${r.linhas.map((l, i) => `<tr><td class="n">${i + 2}</td><td>${l.ico} ${l.nome}</td><td class="num f" data-f="=SOMASE(Lançamentos!B:B;A${i + 2};Lançamentos!D:D)">${brl(l.gasto)}</td><td class="num">${pct(l.teto)}</td><td class="num f" data-f="=Renda*C${i + 2}">${brl(l.tetoR)}</td><td class="num f ${l.excesso > 0 ? 'neg' : 'pos'}" data-f="=D${i + 2}-B${i + 2}">${brl(l.tetoR - l.gasto)}</td><td class="num f" data-f="=B${i + 2}/D${i + 2}">${pct(l.uso)}</td></tr>`).join('')}
        <tr class="tot"><td class="n">${CATS.length + 2}</td><td>Renda</td><td class="num">${brl(r.renda)}</td><td colspan="4"></td></tr>
        <tr class="tot"><td class="n">${CATS.length + 3}</td><td>Sobra</td><td class="num f ${r.sobra < 0 ? 'neg' : 'pos'}" data-f="=B${CATS.length + 2}-SOMA(B2:B${CATS.length + 1})">${brl(r.sobra)}</td><td colspan="4"></td></tr></tbody>`;
    } else {
      const P = plano(mesAtual);
      tabela = `<thead><tr><th class="n"></th><th>A</th><th>B</th><th>C</th><th>D</th></tr></thead><tbody>
        <tr class="cab"><td class="n">1</td><td>Etapa</td><td>Alvo</td><td>Meses</td><td>Data prevista</td></tr>
        ${P.etapas.map((e, i) => `<tr><td class="n">${i + 2}</td><td>${e.t}</td><td class="num">${brl(e.alvo)}</td><td class="num f" data-f="=ARREDONDAR.PARA.CIMA((B${i + 2}-Guardado)/Ritmo;0)">${isFinite(e.meses) ? e.meses : '—'}</td><td>${i === 0 ? 'este mês' : isFinite(e.meses) ? dataFutura(e.meses) : '—'}</td></tr>`).join('')}
        <tr class="tot"><td class="n">6</td><td>Ritmo com plano (sobra + cortes)</td><td class="num">${brl(P.sobraPlano)}</td><td colspan="2"></td></tr></tbody>`;
    }
    return `<div class="grid"><section class="card c12"><h2>Planilha de ${nomeMes(mesAtual)} <small>é ela que alimenta todo o painel</small></h2>
      <div class="botoes" style="justify-content:space-between;margin-bottom:6px">
        <div class="abas">${[['lanc', 'Lançamentos'], ['resumo', 'Resumo'], ['plano', 'Plano']].map(([id, n]) => `<button data-aba="${id}" class="${aba === id ? 'ativo' : ''}">${n}</button>`).join('')}</div>
        <div class="botoes"><button class="btn sec" id="importar">Importar .xlsx</button><button class="btn verde" id="exportar">${im('planilha', '')}Baixar Excel</button></div></div>
      <div class="formula-barra" id="fbarra"><b>fx</b> <span>Toque numa célula verde para ver a fórmula</span></div>
      <div class="planilha-wrap"><table class="planilha">${tabela}</table></div>
      <p class="mut" style="margin-top:12px">O arquivo do Excel sai com 3 abas e fórmulas vivas (SOMASE, tetos e sobra) — dá para abrir no Excel, Numbers ou Google Planilhas e reimportar depois.</p>
      <input type="file" id="arquivo" accept=".xlsx,.xls,.csv" hidden></section></div>`;
  },
};

// Seletor de dia do mês (1 a 31): toque em vez de digitar, sem chance de cair o salário no lugar do dia.
function seletorDia(id, valor) {
  return `<div class="dias" id="${id}" data-valor="${valor}" role="radiogroup">${Array.from({ length: 31 }, (_, i) => `<button type="button" role="radio" aria-checked="${i + 1 === valor}" class="${i + 1 === valor ? 'sel' : ''}" data-dia="${i + 1}">${i + 1}</button>`).join('')}</div>`;
}
function ligarSeletorDia(id) {
  const g = $('#' + id); if (!g) return;
  g.onclick = (e) => { const b = e.target.closest('[data-dia]'); if (!b) return; g.dataset.valor = b.dataset.dia; $$('[data-dia]', g).forEach((x) => { const on = x === b; x.classList.toggle('sel', on); x.setAttribute('aria-checked', on); }); };
}
const diaEscolhido = (id) => parseInt($('#' + id)?.dataset.valor, 10) || 5;
function vazio(img, txt) { return `<div class="vazio">${im(img, 'flutua')}<p>${txt}</p></div>`; }
function itemLanc(l) {
  const c = l.tipo === 'renda' ? { img: 'dinheiro', nome: 'Renda extra', cor: '#5DBB86' } : CAT[l.cat];
  return `<div class="item"><span class="tile p" style="background:${c.cor}2e">${im(c.img, '')}</span><div style="min-width:0"><b>${c.nome}</b><p>${l.data.split('-').reverse().slice(0, 2).join('/')}${l.obs ? ' · ' + esc(l.obs) : ''}</p></div>
    <span class="v ${l.tipo === 'renda' ? 'pos' : ''}">${l.tipo === 'renda' ? '+' : '−'}${brl0(l.valor)}</span><button class="apagar" data-apagar="${l.id}" title="Apagar">✕</button></div>`;
}
function blocoNivel(nv) {
  return `<div class="nivel-topo">${tile(nv.img, 'menta', 'g')}<div><b>${nv.nome}</b><span>${nv.prox ? `Faltam ${nv.prox.xp - S.xp} XP para ${nv.prox.nome}` : 'Nível máximo!'}</span></div></div>
    <div class="xp-barra"><i data-w="${nv.prog * 100}%"></i></div>`;
}
function ofensivaSemana() {
  const dias = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
  const [sa, sm, sd] = semanaChave().split('-').map(Number); const seg = new Date(sa, sm - 1, sd);
  const datas = new Set(S.lanc.filter((l) => !l.demo).map((l) => (l.criado ? isoLocal(new Date(l.criado)) : '')));
  return dias.map((d, i) => { const x = new Date(seg); x.setDate(x.getDate() + i); const on = datas.has(isoLocal(x)); return `<div class="${on ? 'on' : ''}"><i>${on ? im('fogo', '') : '·'}</i>${d}</div>`; }).join('');
}

// ---------- Navegação ----------
function ir(v) {
  if (v === 'lancar') { abrirLancar(); return; }
  viewAtual = v;
  $$('#nav button').forEach((b) => b.classList.toggle('ativo', b.dataset.view === v));
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function render() {
  const el = $('#view');
  el.innerHTML = VIEWS[viewAtual]();
  animarGraficos(el);
  if (viewAtual === 'inicio') { mostrarConvite(); ligarTreinador(); }
  $('#mesTitulo').textContent = nomeMes(mesAtual);
  atualizarTopo();
}
// Treinador: o porquinho mostra o que fazer agora e troca de dica a cada 7 segundos.
let treinoTimer = null;
function dicasDoMomento() {
  const d = lembretes().map((l) => ({ ico: l.ico, t: l.t, p: l.p, acao: l.acao }));
  const r = resumo(chaveMes(new Date()));
  const ms = missoes().filter((m) => !m.ok).sort((a, b) => b.atual / b.alvo - a.atual / a.alvo);
  if (ms[0]) d.push({ t: `Missão: ${ms[0].nome}`, p: `${ms[0].atual} de ${ms[0].alvo} feito. Vale +${ms[0].xp} XP.`, acao: () => ir('conquistas') });
  const nv = nivel();
  if (nv.prox) d.push({ t: `Faltam ${nv.prox.xp - S.xp} XP para ${nv.prox.nome}`, p: 'Cada lançamento vale +10 XP. Bora subir de nível?', acao: () => abrirLancar() });
  if (!S.perfil?.guardado) d.push({ t: 'Quanto você já tem guardado?', p: 'Informe no plano e veja em quanto tempo chega na meta.', acao: () => ir('plano') });
  if (r.gastos.length >= 5) d.push({ t: 'Confira seus gargalos', p: 'Veja quais categorias passaram do teto e quanto dá para cortar.', acao: () => ir('fluxo') });
  return d.length ? d : [{ t: 'Tudo em dia! 🎉', p: 'Volte amanhã para manter a sequência acesa.', acao: () => ir('conquistas') }];
}
function ligarTreinador() {
  const c = $('#treinador'); if (!c) return;
  clearInterval(treinoTimer);
  const dicas = dicasDoMomento(); let i = 0;
  const mostrar = () => {
    const d = dicas[i % dicas.length];
    const b = $('.tr-bolha', c); b.classList.remove('troca'); void b.offsetWidth; b.classList.add('troca');
    $('#trRotulo').textContent = dicas.length > 1 ? `Próximo passo · ${(i % dicas.length) + 1} de ${dicas.length}` : 'Próximo passo';
    $('#trTexto').innerHTML = `${esc(d.t)}<span>${esc(d.p)}</span>`;
    $('#trBtn').onclick = () => d.acao();
    i++;
  };
  c.hidden = false; mostrar();
  if (dicas.length > 1) treinoTimer = setInterval(() => { if (document.hidden || !$('#treinador')) return clearInterval(treinoTimer); mostrar(); }, 7000);
}
// Convite suave para os lembretes: aparece só se ainda não ativou, não recusou nesta semana e já lançou algo.
async function mostrarConvite() {
  const c = $('#convite'); if (!c || !USUARIO?.email || !S.lanc.some((l) => !l.demo)) return;
  let recusou = 0; try { recusou = +localStorage.getItem('poupei-convite-nao') || 0; } catch (e) { /* ok */ }
  if (Date.now() - recusou < 7 * 864e5 || (pushSuportado() && Notification.permission === 'denied') || (await pushAtivo())) return;
  c.hidden = false;
  $('#conviteSim').onclick = () => ativarAvisos();
  $('#conviteNao').onclick = () => { try { localStorage.setItem('poupei-convite-nao', Date.now()); } catch (e) { /* ok */ } c.hidden = true; };
}
function atualizarTopo() {
  const nv = nivel();
  $('#nivelChip').innerHTML = `${im(nv.img, 'flutua')}<span class="nc-txt"><b>${nv.nome}</b><small>${S.xp} XP${nv.prox ? ` · faltam ${nv.prox.xp - S.xp}` : ''}</small><i class="nc-barra"><em style="width:${Math.round(nv.prog * 100)}%"></em></i></span>${S.ofensiva.dias ? `<span class="nc-fogo">${im('fogo', '')}${S.ofensiva.dias}</span>` : ''}`;
  // Cartão do menu: a próxima etapa do plano e quanto já foi guardado para ela.
  const P = S.perfil ? plano(chaveMes(new Date())) : null;
  const prox = P ? (P.etapas.slice(1).find((e) => e.prog < 1) || P.etapas[3]) : null;
  $('#sidebarNivel').innerHTML = prox ? `<div class="premio"><small>Próxima etapa</small><b>${esc(prox.t)}</b><span class="v">${brl0(P.guardado)} de ${brl0(prox.alvo)}</span>
    <div class="xp-mini"><i data-w="${prox.prog * 100}%"></i></div><small>${isFinite(prox.meses) ? (prox.meses ? `faltam ${prox.meses} meses no seu ritmo` : 'concluída!') : 'faça sobrar dinheiro para começar'}</small>${im('cofrinho', 'flutua')}</div>` : '';
  animarGraficos($('#sidebarNivel'));
  const n = lembretes().length; const b = $('#sinoNum');
  b.hidden = !n; b.textContent = n;
  const h = new Date().getHours();
  $('#saudacao').textContent = `${h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'}, ${S.perfil?.nome || ''}`;
}

// ---------- Modal: lançar ----------
function abrirModal(html) { $('#modalCorpo').innerHTML = html; $('#modal').hidden = false; }
function fecharModal() { $('#modal').hidden = true; }

function abrirLancar(catInicial) {
  const r = resumo(chaveMes(new Date()));
  let cat = catInicial || 'mercado'; let tipo = 'gasto';
  abrirModal(`<h3>Novo lançamento</h3><p class="mut">Cada lançamento vale <b class="alerta">+10 XP</b> na sua jornada.</p>
    <div class="abas" style="margin-top:14px"><button data-t="gasto" class="ativo">Gasto</button><button data-t="renda">Renda extra</button></div>
    <div class="valor-gigante"><input id="lv" inputmode="decimal" placeholder="R$ 0,00" autocomplete="off"><small>valor</small></div>
    <p class="mut dica-cartao">No cartão, lance o valor da fatura. Não lance de novo as compras que já estão nela.</p><div class="chips" id="lchips">${CATS.map((c) => `<button class="chip ${c.id === cat ? 'sel' : ''}" style="--c:${c.cor}" data-c="${c.id}">${im(c.img, '')}${c.nome.split(' ')[0]}${r.fixasFaltando.some((f) => f.id === c.id) ? '<em class="pend">pendente</em>' : ''}</button>`).join('')}</div>
    <div class="botoes" style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
      <div class="campo" style="margin:0"><label>Data</label><input type="date" id="ld" value="${hojeISO()}"></div>
      <div class="campo" style="margin:0"><label>Observação</label><input id="lo" placeholder="opcional"></div></div>
    <div class="botoes" style="margin-top:18px"><button class="btn sec" data-fechar>Cancelar</button><button class="btn" id="lsalvar" style="flex:1">Lançar</button></div>`);
  const inp = $('#lv'); setTimeout(() => inp.focus(), 200);
  inp.addEventListener('input', () => { const d = inp.value.replace(/\D/g, ''); inp.value = d ? brl(parseInt(d, 10) / 100) : ''; });
  $$('#lchips .chip').forEach((b) => b.onclick = () => { cat = b.dataset.c; $$('#lchips .chip').forEach((x) => x.classList.toggle('sel', x === b)); });
  $$('[data-t]', $('#modalCorpo')).forEach((b) => b.onclick = () => { tipo = b.dataset.t; $$('[data-t]').forEach((x) => x.classList.toggle('ativo', x === b)); $('#lchips').style.display = tipo === 'renda' ? 'none' : ''; });
  const salvarL = () => {
    const valor = lerValor(inp.value);
    if (!valor) { inp.parentElement.classList.remove('pop'); void inp.offsetWidth; inp.parentElement.classList.add('pop'); inp.focus(); return; }
    S.lanc.push({ id: uid(), data: $('#ld').value || hojeISO(), cat: tipo === 'renda' ? 'outros' : cat, tipo, valor, obs: $('#lo').value.trim(), criado: new Date().toISOString() });
    fecharModal();
    ganharXP(10, tipo === 'renda' ? 'renda registrada' : CAT[cat].nome);
    if (registrarOfensiva()) setTimeout(() => ganharXP(15, `sequência de ${S.ofensiva.dias} dia(s)`), 400);
    const r2 = resumo(chaveMes(new Date()));
    const l = r2.linhas.find((x) => x.id === cat);
    if (tipo === 'gasto' && l.uso > 1) setTimeout(() => toast(`<b>${l.nome}</b> passou do teto do mês`, l.img), 1200);
    conferirConquistas(); salvar(); render();
  };
  $('#lsalvar').onclick = salvarL;
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') salvarL(); });
}

function abrirAjustes() {
  const p = S.perfil;
  abrirModal(`<h3>Ajustes</h3><p class="mut" style="margin-bottom:16px">${USUARIO?.email ? 'Seus dados ficam salvos na sua conta e aparecem em todos os seus aparelhos.' : 'Seus dados ficam só neste aparelho.'}</p>
    ${USUARIO?.email ? `<div class="conta">${tile('cofrinho', 'menta', 'p')}<div><small>Conectado · ${NUVEM.ultimo ? `salvo na nuvem às ${NUVEM.ultimo.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : navigator.onLine ? 'sincronizando…' : 'sem internet: salvo no aparelho'}</small><b>${esc(USUARIO.email)}</b></div><a class="btn sec mini" href="/oauth2/sign_out?rd=%2Fpub%2Fentrar.html">Sair</a></div>
    <div class="conta">${tile('sino', 'gelo', 'p')}<div><small>Lembretes no celular</small><b id="alemb">verificando…</b></div><button class="btn sec mini" id="alembBtn">…</button></div>
    <div class="campo"><label>Horário do lembrete</label><select id="ahora">${[8, 12, 18, 19, 20, 21].map((h) => `<option value="${h}" ${(p.horaAviso || 20) === h ? 'selected' : ''}>${h}h</option>`).join('')}</select></div>` : ''}
    ${!ehApp() ? '<a class="btn sec cheio" href="/pub/instalar.html" style="margin-bottom:16px;text-decoration:none">Instalar o PouPei na tela inicial</a>' : ''}
    <div class="campo"><label>Seu nome</label><input id="an" value="${esc(p.nome)}"></div>
    <div class="campo"><label>Salário líquido mensal</label><input id="as" inputmode="decimal" value="${brl(p.salario)}"></div>
    <div class="campo"><label>Renda só de ${nomeMes(mesAtual)} (se for diferente)</label><input id="am" inputmode="decimal" value="${S.rendaMes[mesAtual] != null ? brl(S.rendaMes[mesAtual]) : ''}" placeholder="igual ao salário"></div>
    <div class="campo"><label>Em que dia o salário cai?</label>${seletorDia('ad', p.diaPagamento || 5)}</div>
    <div class="campo"><label>Meta (${esc(p.meta?.nome || '')})</label><input id="av" inputmode="decimal" value="${p.meta?.valor ? brl(p.meta.valor) : ''}" placeholder="automática: reserva de 6 meses"></div>
    <div class="botoes"><button class="btn" id="asalvar" style="flex:1">Salvar</button></div>
    ${USUARIO?.email ? `<div class="conta" style="margin-top:18px">${tile('cartao', 'pessego', 'p')}<div><small>Assinatura</small><b>${textoAssinatura(ACESSO)}</b></div>${ACESSO?.assinante ? '<button class="btn sec mini" id="aportal">Gerenciar</button>' : ''}</div>` : ''}
    <div class="botoes" style="margin-top:18px"><button class="btn sec" id="ademo">Preencher com exemplo</button><button class="btn sec" id="azerar" style="color:var(--vermelho)">Apagar tudo</button></div>`);
  ligarSeletorDia('ad');
  $('#asalvar').onclick = () => {
    p.nome = $('#an').value.trim() || p.nome; p.salario = lerValor($('#as').value) || p.salario;
    const m = $('#am').value.trim(); if (m) S.rendaMes[mesAtual] = lerValor(m); else delete S.rendaMes[mesAtual];
    p.diaPagamento = diaEscolhido('ad'); if ($('#ahora')) p.horaAviso = parseInt($('#ahora').value, 10); marcarPerfil();
    const v = lerValor($('#av').value); p.meta = { ...(p.meta || {}), valor: v || 0 };
    salvar(); fecharModal(); render(); toast('Ajustes salvos', 'check');
  };
  if ($('#aportal')) $('#aportal').onclick = (e) => abrirStripe('/api/portal', e.currentTarget);
  if ($('#alembBtn')) pushAtivo().then((on) => {
    $('#alemb').textContent = on ? 'Ligados neste aparelho' : 'Desligados';
    $('#alembBtn').textContent = on ? 'Desligar' : 'Ligar';
    $('#alembBtn').onclick = async () => { if (on) await desativarAvisos(); else await ativarAvisos(); fecharModal(); };
  });
  $('#ademo').onclick = () => { preencherExemplo(); fecharModal(); render(); toast('Exemplo carregado. Explore o painel!', 'estrela'); };
  $('#azerar').onclick = async () => {
    if (!confirm(USUARIO?.email ? 'Apagar todos os seus dados, neste aparelho e na nuvem?' : 'Apagar todos os dados deste aparelho?')) return;
    const ids = S.lanc.map((l) => l.id).concat(S.apagados || []);
    S = Object.assign(estadoVazio(), { apagados: ids, perfilEm: new Date().toISOString() });
    salvar(true); await sincronizar(); location.reload();
  };
}

function preencherExemplo() {
  const k = chaveMes(new Date()); const sal = S.perfil.salario || 4500;
  const base = [['moradia', .30], ['luz', .045], ['agua', .018], ['internet', .03], ['cartao', .16], ['mercado', .14], ['transporte', .08], ['lazer', .11], ['assinaturas', .035], ['saude', .03]];
  for (let m = -4; m <= 0; m++) {
    const mk = somaMes(k, m);
    base.forEach(([c, f], i) => {
      const dia = String(Math.min(27, 3 + i * 2)).padStart(2, '0');
      if (m === 0 && ['agua', 'internet'].includes(c)) return;
      S.lanc.push({ id: uid(), data: `${mk}-${dia}`, cat: c, tipo: 'gasto', valor: Math.round(sal * f * (0.85 + Math.random() * 0.3)), obs: '', criado: `${mk}-${dia}T12:00:00.000Z`, demo: true });
    });
  }
  salvar();
}

// ---------- Excel (SheetJS) ----------
function exportarExcel() {
  if (!window.XLSX) { toast('Carregando o motor do Excel, tente de novo em instantes', 'alarme'); return; }
  const r = resumo(mesAtual); const P = plano(mesAtual);
  const wb = XLSX.utils.book_new();
  const ls = S.lanc.slice().sort((a, b) => a.data.localeCompare(b.data));
  const aoa = [['Data', 'Categoria', 'Tipo', 'Valor', 'Observação', 'Mês']];
  ls.forEach((l) => aoa.push([l.data, l.tipo === 'renda' ? 'Renda extra' : CAT[l.cat].nome, l.tipo === 'renda' ? 'Renda' : TIPOS[CAT[l.cat].tipo].nome, l.valor, l.obs || '', l.data.slice(0, 7)]));
  const ws1 = XLSX.utils.aoa_to_sheet(aoa);
  ws1['!cols'] = [{ wch: 12 }, { wch: 20 }, { wch: 16 }, { wch: 12 }, { wch: 28 }, { wch: 9 }];
  XLSX.utils.book_append_sheet(wb, ws1, 'Lançamentos');

  const n = CATS.length;
  const res = [['Mês', mesAtual], ['Renda', r.renda], [], ['Categoria', 'Gasto', 'Teto %', 'Teto R$', 'Diferença', 'Uso']];
  CATS.forEach((c) => res.push([c.nome, 0, c.teto, 0, 0, 0]));
  res.push([], ['Total gastos', 0], ['Sobra', 0], ['Taxa de poupança', 0]);
  const ws2 = XLSX.utils.aoa_to_sheet(res);
  CATS.forEach((c, i) => {
    const row = 5 + i;
    ws2[`B${row}`] = { t: 'n', f: `SUMIFS('Lançamentos'!D:D,'Lançamentos'!B:B,A${row},'Lançamentos'!F:F,$B$1)`, v: r.porCat[c.id] };
    ws2[`D${row}`] = { t: 'n', f: `$B$2*C${row}`, v: r.renda * c.teto };
    ws2[`E${row}`] = { t: 'n', f: `D${row}-B${row}`, v: r.renda * c.teto - r.porCat[c.id] };
    ws2[`F${row}`] = { t: 'n', f: `IF(D${row}=0,0,B${row}/D${row})`, v: 0 };
  });
  const tot = 5 + n + 1;
  ws2[`B${tot}`] = { t: 'n', f: `SUM(B5:B${4 + n})`, v: r.total };
  ws2[`B${tot + 1}`] = { t: 'n', f: `B2-B${tot}`, v: r.sobra };
  ws2[`B${tot + 2}`] = { t: 'n', f: `IF(B2=0,0,B${tot + 1}/B2)`, v: r.taxa };
  ws2['!cols'] = [{ wch: 20 }, { wch: 14 }, { wch: 9 }, { wch: 14 }, { wch: 14 }, { wch: 9 }];
  XLSX.utils.book_append_sheet(wb, ws2, 'Resumo');

  const pl = [['Guardado hoje', P.guardado], ['Ritmo mensal com plano', P.sobraPlano], [], ['Etapa', 'Alvo', 'Meses']];
  P.etapas.forEach((e) => pl.push([e.t, e.alvo, 0]));
  pl.push([], ['Cortes sugeridos', 'Economia/mês', 'Motivo']);
  P.cortes.forEach((c) => pl.push([c.cat.nome, Math.round(c.valor), c.motivo]));
  const ws3 = XLSX.utils.aoa_to_sheet(pl);
  P.etapas.forEach((e, i) => { const row = 5 + i; ws3[`C${row}`] = i === 0 ? { t: 'n', v: 1 } : { t: 'n', f: `IF($B$2<=0,"—",MAX(0,ROUNDUP((B${row}-$B$1)/$B$2,0)))`, v: isFinite(e.meses) ? e.meses : 0 }; });
  ws3['!cols'] = [{ wch: 34 }, { wch: 14 }, { wch: 60 }];
  XLSX.utils.book_append_sheet(wb, ws3, 'Plano');

  XLSX.writeFile(wb, `poupei-${mesAtual}.xlsx`);
  if (!S.medalhas.includes('planilha')) { darMedalha('planilha'); ganharXP(30, 'planilha exportada'); salvar(); }
}
function importarExcel(file) {
  const fr = new FileReader();
  fr.onload = () => {
    try {
      const wb = XLSX.read(fr.result, { type: 'array' });
      const ws = wb.Sheets['Lançamentos'] || wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(ws, { raw: false });
      const porNome = Object.fromEntries(CATS.map((c) => [c.nome.toLowerCase(), c.id]));
      let n = 0;
      rows.forEach((row) => {
        const valor = lerValor(row.Valor); if (!valor) return;
        let data = String(row.Data || hojeISO());
        if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(data)) { const [d, m, a] = data.split('/'); data = `${a.length === 2 ? '20' + a : a}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`; }
        const renda = String(row.Tipo || '').toLowerCase() === 'renda';
        const cat = porNome[String(row.Categoria || '').toLowerCase()] || 'outros';
        if (S.lanc.some((l) => l.data === data && l.valor === valor && l.cat === cat)) return;
        S.lanc.push({ id: uid(), data: data.slice(0, 10), cat, tipo: renda ? 'renda' : 'gasto', valor, obs: row['Observação'] || '', criado: new Date().toISOString() });
        n++;
      });
      salvar(); render(); toast(`<b>${n}</b> lançamentos importados`, 'planilha');
      if (n) ganharXP(Math.min(100, n * 2), 'importação');
    } catch (e) { toast('Não consegui ler esse arquivo', 'planilha'); }
  };
  fr.readAsArrayBuffer(file);
}

// ---------- Boas-vindas ----------
function onboarding() {
  const el = $('#onboarding'); el.hidden = false; $('#app').hidden = true;
  const dados = { nome: '', salario: 0, meta: { nome: 'Reserva de emergência', valor: 0 }, diaPagamento: 5 };
  let passo = 0;
  const passos = [
    () => `<div class="campo"><label>Como podemos te chamar?</label><input id="obn" placeholder="Seu nome" value="${esc(dados.nome)}" autocomplete="given-name"></div>`,
    () => `<div class="valor-gigante"><input id="obs" inputmode="decimal" placeholder="R$ 0,00" value="${dados.salario ? brl(dados.salario) : ''}"><small>salário líquido por mês (o que cai na conta)</small></div>
       <div class="campo"><label>Em que dia o salário cai?</label>${seletorDia('obd', dados.diaPagamento)}</div>`,
    () => `<p class="mut" style="margin-bottom:12px">Qual é o seu grande objetivo?</p><div class="metas-op">${[['escudo', 'Reserva de emergência'], ['cartao', 'Quitar dívidas'], ['foguete', 'Viagem'], ['casa', 'Casa própria'], ['carro', 'Carro'], ['grafico', 'Começar a investir']].map(([i, n]) => `<button data-meta="${n}" class="${dados.meta.nome === n ? 'sel' : ''}">${im(i, '')}${n}</button>`).join('')}</div>
       <div class="campo"><label>Valor da meta (opcional)</label><input id="obv" inputmode="decimal" placeholder="deixe vazio para calcularmos"></div>`,
  ];
  const titulos = [['Bem-vindo ao PouPei', 'Seu dinheiro vira um painel vivo: você lança, o sistema mostra os gargalos e monta o plano.'], ['Quanto entra por mês?', 'É a base de todos os cálculos. Dá para mudar depois.'], ['Pra onde vamos?', 'O plano de economia vai trabalhar em direção a essa meta.']];
  const desenhar = () => {
    el.innerHTML = `<div class="ob-caixa"><div class="logo ob-logo"><img class="logo-simbolo" src="/icons/logo.webp" alt=""><span class="logo-txt"><span class="w">Pou<b>Pei</b></span><small>suas finanças em jogo</small></span></div><img class="ilu" src="/icons/heroi.webp" alt=""><h1>${titulos[passo][0]}</h1><p>${titulos[passo][1]}</p>
      <div class="ob-passos">${passos.map((_, i) => `<i class="${i <= passo ? 'on' : ''}"></i>`).join('')}</div>
      <div class="ob-form" key="${passo}">${passos[passo]()}<button class="btn cheio" id="obok">${passo < 2 ? 'Continuar →' : 'Montar meu painel'}</button></div></div>`;
    const f = $('.ob-form input'); if (f) setTimeout(() => f.focus(), 300);
    ligarSeletorDia('obd');
    const obs = $('#obs'); if (obs) obs.addEventListener('input', () => { const d = obs.value.replace(/\D/g, ''); obs.value = d ? brl(parseInt(d, 10) / 100) : ''; });
    $$('[data-meta]').forEach((b) => b.onclick = () => { dados.meta.nome = b.dataset.meta; $$('[data-meta]').forEach((x) => x.classList.toggle('sel', x === b)); });
    $$('.ob-form input').forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#obok').click(); }));
    $('#obok').onclick = () => {
      if (passo === 0) { dados.nome = $('#obn').value.trim(); if (!dados.nome) return $('#obn').focus(); }
      if (passo === 1) { dados.salario = lerValor($('#obs').value); dados.diaPagamento = diaEscolhido('obd'); if (!dados.salario) return $('#obs').focus(); }
      if (passo === 2) { dados.meta.valor = lerValor($('#obv').value); S.perfil = dados; S.xp = 0; marcarPerfil(); salvar(); el.hidden = true; iniciarApp(); confete(); setTimeout(() => ganharXP(25, 'perfil criado'), 600); return; }
      passo++; desenhar();
    };
  };
  desenhar();
}

// ---------- Eventos globais ----------
function ligarEventos() {
  $('#nav').addEventListener('click', (e) => { const b = e.target.closest('button[data-view]'); if (b) ir(b.dataset.view); });
  $('#mesAnt').onclick = () => { mesAtual = somaMes(mesAtual, -1); render(); };
  $('#mesProx').onclick = () => { mesAtual = somaMes(mesAtual, 1); render(); };
  $('#ajustesBtn').onclick = abrirAjustes;
  $('#sinoBtn').onclick = () => {
    const ls = lembretes();
    $('#lembretesLista').innerHTML = ls.length ? ls.map((l, i) => `<div class="lembrete" data-i="${i}" style="animation-delay:${i * 0.06}s">${tile(l.ico, '', 'p')}<div><b>${l.t}</b><p>${l.p}</p></div></div>`).join('') : vazio('trofeu', 'Tudo em dia por aqui!');
    $$('.lembrete').forEach((el) => el.onclick = () => { $('#gaveta').hidden = true; ls[el.dataset.i].acao(); });
    pushAtivo().then((on) => { $('#ativarAvisos').textContent = on ? 'Lembretes ativados neste aparelho ✓' : 'Receber lembretes no celular (+20 XP)'; });
    $('#gaveta').hidden = false;
  };
  $('#ativarAvisos').onclick = ativarAvisos;
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-fechar]')) { $('#modal').hidden = true; $('#gaveta').hidden = true; return; }
    const go = e.target.closest('[data-go]'); if (go) return ir(go.dataset.go);
    if (e.target.closest('[data-acao="lancar"]')) return abrirLancar();
    const ap = e.target.closest('[data-apagar]');
    if (ap) { S.lanc = S.lanc.filter((l) => l.id !== ap.dataset.apagar); S.apagados = [...(S.apagados || []), ap.dataset.apagar]; salvar(); render(); toast('Lançamento apagado', 'caixa'); return; }
    const aba = e.target.closest('[data-aba]'); if (aba) { VIEWS._aba = aba.dataset.aba; render(); return; }
    const cel = e.target.closest('td[data-f]'); if (cel) { $('#fbarra').innerHTML = `<b>fx</b> <span>${esc(cel.dataset.f)}</span>`; return; }
    if (e.target.id === 'exportar') exportarExcel();
    if (e.target.id === 'importar') $('#arquivo').click();
  });
  document.addEventListener('change', (e) => {
    if (e.target.id === 'arquivo' && e.target.files[0]) importarExcel(e.target.files[0]);
    if (e.target.id === 'guardadoInp') { S.perfil.guardado = lerValor(e.target.value); marcarPerfil(); salvar(); render(); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('#modal').hidden = true; $('#gaveta').hidden = true; } });
}

// Lembretes no celular (Web Push): o servidor decide o momento e manda no máximo 1 por dia.
const b64url = (t) => { const p = '='.repeat((4 - (t.length % 4)) % 4); const r = atob((t + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...r].map((c) => c.charCodeAt(0))); };
const pushSuportado = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const ehApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ehIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
async function pushAtivo() {
  if (!pushSuportado() || Notification.permission !== 'granted') return false;
  try { const reg = await navigator.serviceWorker.ready; return !!(await reg.pushManager.getSubscription()); } catch (e) { return false; }
}
async function ativarAvisos() {
  if (!pushSuportado()) {
    toast(ehIOS() && !ehApp() ? 'No iPhone, instale o PouPei na tela de início para receber lembretes.' : 'Este navegador não recebe lembretes.', 'sino');
    if (ehIOS()) setTimeout(() => { location.href = '/pub/instalar.html'; }, 1600);
    return false;
  }
  if (!USUARIO?.email) { toast('Entre com sua conta para ativar os lembretes.', 'sino'); return false; }
  const p = await Notification.requestPermission();
  if (p !== 'granted') { toast('Tudo bem! Dá para ativar depois nos ajustes.', 'sino'); return false; }
  try {
    const { chave } = await fetch('/api/push/chave').then((r) => r.json());
    const reg = await navigator.serviceWorker.ready;
    const insc = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64url(chave) });
    const r = await fetch('/api/push/inscrever', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ inscricao: insc.toJSON() }) });
    if (!r.ok) throw new Error('servidor');
  } catch (e) { toast('Não consegui ativar agora. Tente de novo em instantes.', 'sino'); return false; }
  if (S.perfil) { S.perfil.lembretes = true; marcarPerfil(); }
  if (!S.medalhas.includes('lembretes')) { darMedalha('lembretes'); ganharXP(20, 'lembretes ativados'); }
  salvar(); render();
  toast('Lembretes ativados. Até mais tarde! 🐷', 'sino');
  return true;
}
async function desativarAvisos() {
  try {
    const reg = await navigator.serviceWorker.ready; const insc = await reg.pushManager.getSubscription();
    if (insc) { await fetch('/api/push/sair', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ inscricao: insc.toJSON() }) }); await insc.unsubscribe(); }
  } catch (e) { /* ok */ }
  if (S.perfil) { S.perfil.lembretes = false; marcarPerfil(); salvar(); }
  toast('Lembretes desligados neste aparelho.', 'sino');
}

// ---------- Assinatura ----------
let ACESSO = null; // resposta de /api/acesso
async function verAcesso() {
  try {
    const r = await fetch('/api/acesso', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    if (r.ok && (r.headers.get('content-type') || '').includes('json')) {
      ACESSO = await r.json(); ACESSO.visto = Date.now();
      try { localStorage.setItem('poupei-acesso:' + USUARIO.email, JSON.stringify(ACESSO)); } catch (e) { /* ok */ }
      return ACESSO;
    }
  } catch (e) { /* offline */ }
  try { ACESSO = JSON.parse(localStorage.getItem('poupei-acesso:' + USUARIO.email) || 'null'); } catch (e) { ACESSO = null; }
  // Sem internet: vale o último acesso confirmado nos últimos 7 dias.
  if (ACESSO && Date.now() - (ACESSO.visto || 0) > 7 * 864e5) ACESSO = { ...ACESSO, liberado: false, situacao: 'offline' };
  return ACESSO;
}
const dataBR = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '');
function textoAssinatura(a) {
  if (!a) return '';
  return { dono: 'Acesso de dono', trialing: `Teste grátis até ${dataBR(a.periodo_fim)}`, active: `Ativa · renova em ${dataBR(a.periodo_fim)}`, past_due: 'Pagamento atrasado: atualize o cartão' }[a.situacao] || 'Sem assinatura ativa';
}
async function abrirStripe(rota, botao) {
  if (botao) { botao.disabled = true; botao.dataset.txt = botao.innerHTML; botao.innerHTML = 'Abrindo…'; }
  try {
    const r = await fetch(rota, { method: 'POST', credentials: 'same-origin' }).then((x) => x.json());
    if (r.url) { location.href = r.url; return; }
    toast(r.erro || 'Não consegui abrir agora.', 'cartao');
  } catch (e) { toast('Sem conexão. Tente de novo.', 'cartao'); }
  if (botao) { botao.disabled = false; botao.innerHTML = botao.dataset.txt; }
}
function telaAssinatura(a) {
  const el = $('#onboarding'); el.hidden = false; $('#app').hidden = true;
  const voltou = (a?.situacao || '') === 'canceled' || (a?.situacao || '') === 'vencida' || a?.assinante;
  const teste = a?.teste_disponivel;
  const itens = [['grafico', 'Painel vivo', 'para onde vai cada real, com gargalos marcados'], ['bussola', 'Plano com prazos', 'quanto cortar e quando você chega na meta'], ['trofeu', 'Jornada e missões', 'XP, níveis e medalhas que dão vontade de voltar'], ['sino', 'Lembretes gentis', 'no máximo um por dia, na hora que você escolher'], ['escudo', 'Dados na nuvem', 'no celular e no computador, sempre juntos'], ['planilha', 'Planilha Excel', 'baixe tudo com fórmulas quando quiser']];
  el.innerHTML = `<div class="paywall">
    <div class="pw-ilu"><img src="/pub/img/ilu-assinar.webp" alt="" class="flutua"></div>
    <div class="pw-corpo">
      <div class="logo"><img class="logo-simbolo" src="/icons/logo.webp" alt=""><span class="logo-txt"><span class="w">Pou<b>Pei</b></span><small>suas finanças em jogo</small></span></div>
      <h1>${voltou ? 'Seu cofrinho sentiu sua falta' : 'Seu cofrinho está te esperando'}</h1>
      <p class="mut">${voltou ? 'Sua assinatura terminou. Volte a assinar e seus dados continuam exatamente onde você parou.' : 'Organize o salário, encontre os vazamentos e veja seu plano de economia andar, um nível de cada vez.'}</p>
      <ul class="pw-lista">${itens.map(([i, t, d]) => `<li>${tile(i, '', 'p')}<div><b>${t}</b><span>${d}</span></div></li>`).join('')}</ul>
      <div class="pw-preco"><div><b>R$ 19,90</b><span>por mês</span></div>${teste ? '<em>7 dias grátis</em>' : ''}</div>
      <button class="btn cheio" id="pwAssinar">${teste ? 'Começar 7 dias grátis' : 'Assinar o PouPei'}</button>
      <p class="pw-mini">${teste ? 'Você só é cobrado depois do 7º dia. ' : ''}Cancele quando quiser, direto no app.</p>
      <p class="pw-mini">Conectado como <b>${esc(USUARIO?.email || '')}</b> · <a href="/oauth2/sign_out?rd=%2Fpub%2Fentrar.html">trocar de conta</a></p>
    </div></div>`;
  $('#pwAssinar').onclick = (e) => abrirStripe('/api/assinar', e.currentTarget);
}
async function aguardarLiberacao() {
  const el = $('#onboarding'); el.hidden = false; $('#app').hidden = true;
  el.innerHTML = `<div class="ob-caixa"><img class="logo-simbolo flutua" src="/icons/logo.webp" alt="" style="width:120px;height:120px;margin:0 auto 12px"><h1>Liberando seu acesso…</h1><p>Só um instante, estamos confirmando com o Stripe.</p></div>`;
  for (let i = 0; i < 20; i++) {
    const a = await verAcesso();
    if (a?.liberado) { history.replaceState(null, '', '/'); confete(); return true; }
    await new Promise((ok) => setTimeout(ok, 2000));
  }
  return false;
}

function iniciarApp() {
  $('#app').hidden = false;
  const h = location.hash.slice(1);
  if (VIEWS[h]) viewAtual = h;
  render();
  if (h === 'lancar') setTimeout(abrirLancar, 400);
  // Ao abrir, mostra o lembrete mais importante uma vez por dia.
  const ls = lembretes(); const hoje = hojeISO();
  let visto = ''; try { visto = localStorage.getItem('cofre-lembrete-dia') || ''; } catch (e) { /* ok */ }
  if (ls.length && visto !== hoje) { setTimeout(() => toast(ls[0].t, ls[0].ico), 1500); try { localStorage.setItem('cofre-lembrete-dia', hoje); } catch (e) { /* ok */ } }
}

// ---------- Início ----------
// Quem está logado: o porteiro do servidor responde em /oauth2/userinfo.
// Sem internet, usa o último e-mail visto neste aparelho.
async function identificar() {
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 2500);
    const r = await fetch('/oauth2/userinfo', { credentials: 'same-origin', signal: ctl.signal, headers: { Accept: 'application/json' } });
    clearTimeout(t);
    // Sem login (o porteiro responde 401): vai para a tela de entrada e volta para cá depois.
    if (r.status === 401) { location.replace('/pub/entrar.html?rd=' + encodeURIComponent(location.pathname + location.search + location.hash)); return new Promise(() => {}); }
    if (r.ok && (r.headers.get('content-type') || '').includes('json')) {
      const u = await r.json();
      if (u.email) { USUARIO = { email: u.email.toLowerCase(), nome: u.preferredUsername || '' }; localStorage.setItem('poupei-usuario', JSON.stringify(USUARIO)); return; }
    }
  } catch (e) { /* offline ou sem porteiro (prévia local) */ }
  try { USUARIO = JSON.parse(localStorage.getItem('poupei-usuario') || 'null'); } catch (e) { USUARIO = null; }
}

ligarEventos();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
identificar().then(async () => {
  S = carregar();
  // Aparelho novo: puxa os dados da conta antes de mostrar as boas-vindas (espera no máximo 4 s).
  if (USUARIO?.email) {
    const voltouDoStripe = new URLSearchParams(location.search).get('assinatura') === 'ok';
    const a = voltouDoStripe ? ((await aguardarLiberacao()) ? ACESSO : await verAcesso()) : await verAcesso();
    if (a && !a.liberado) { telaAssinatura(a); return; }
    if (new URLSearchParams(location.search).has('assinatura')) history.replaceState(null, '', '/');
    await Promise.race([sincronizar(), new Promise((ok) => setTimeout(ok, 4000))]);
  }
  if (S.perfil) iniciarApp(); else onboarding();
});
