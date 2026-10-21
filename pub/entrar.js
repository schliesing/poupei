// Tela de entrada do PouPei.
// - Volta para a página que a pessoa tentou abrir (só se for deste site).
// - Se este aparelho já entrou antes, oferece "Continuar como <e-mail>" e "Entrar com outra conta".
const rdBruto = new URLSearchParams(location.search).get('rd') || '/';
const rd = rdBruto.startsWith('/') && !rdBruto.startsWith('//') && !rdBruto.startsWith('/pub/') ? rdBruto : '/';
const q = '?rd=' + encodeURIComponent(rd);
const $ = (id) => document.getElementById(id);
$('google').href = '/oauth2/start' + q;          // mantém a conta Google já conectada, se houver
$('email').href = '/entrar/email' + q;           // e-mail + código
$('outraGoogle').onclick = () => { location.href = '/entrar/outra' + q; }; // força escolher a conta no Google

let conhecida = null;
try { conhecida = JSON.parse(localStorage.getItem('poupei-usuario') || 'null'); } catch (e) { conhecida = null; }
if (conhecida && conhecida.email) {
  $('continuar').hidden = false;
  $('formas').hidden = true;
  $('contaEmail').textContent = conhecida.email;
  $('contaLetra').textContent = conhecida.email[0].toUpperCase();
  $('contaBtn').href = '/oauth2/start' + q;
  $('trocar').onclick = () => {
    $('continuar').hidden = true; $('formas').hidden = false;
    // Outra conta: o botão do Google passa a pedir a escolha da conta.
    $('google').href = '/entrar/outra' + q;
    $('outraGoogle').hidden = true;
  };
} else {
  $('outraGoogle').hidden = false;
}
