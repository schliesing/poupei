// Mostra o guia do sistema da pessoa e oferece o botão nativo de instalar quando o navegador permite.
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function mostrar(so) {
  document.querySelectorAll('[data-guia]').forEach((s) => { s.hidden = s.dataset.guia !== so; });
  document.querySelectorAll('[data-so]').forEach((b) => b.classList.toggle('ativo', b.dataset.so === so));
}
document.querySelectorAll('[data-so]').forEach((b) => { b.onclick = () => mostrar(b.dataset.so); });
mostrar(ios ? 'ios' : 'android');
let pedido = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedido = e; document.getElementById('instalarJa').hidden = false; });
document.getElementById('instalarJa').onclick = async () => { if (!pedido) return; pedido.prompt(); await pedido.userChoice; pedido = null; document.getElementById('instalarJa').hidden = true; };
window.addEventListener('appinstalled', () => { document.getElementById('instalarJa').hidden = true; });
