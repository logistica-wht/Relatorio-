/* Instalação como aplicativo (somente quando aberto pelo endereço https). */
(() => {
  const botao = document.querySelector('#instalar');
  let convite = null;
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(e => console.warn(e));
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); convite = e; botao.hidden = false; });
  botao.onclick = async () => { if (!convite) return; await convite.prompt(); convite = null; botao.hidden = true; };
  addEventListener('appinstalled', () => botao.hidden = true);
})();
if (window.appDesktop) for (const nome of ['alert', 'confirm']) {
  const original = window[nome].bind(window);
  window[nome] = msg => { const r = original(msg); window.appDesktop.refocar(); return r; };
}
