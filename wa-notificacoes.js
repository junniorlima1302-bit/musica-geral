// Ativa as notificações no app do WhatsApp (só quando aberto como app próprio).
(function () {
  if (!document.documentElement.classList.contains('wz-solo')) return;
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;

  async function registrar() {
    const reg = await navigator.serviceWorker.register('/sw-whatsapp.js', { scope: '/whatsapp' });
    if (!reg.active) await new Promise(ok => {
      const sw = reg.installing || reg.waiting;
      sw.addEventListener('statechange', () => sw.state === 'activated' && ok());
    });
    return reg;
  }

  async function salvar(reg) {
    const { data } = await supabase.auth.getSession();
    if (!data?.session) throw new Error('Entre com seu usuário para ativar.');
    const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({
      userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
    });
    const { error } = await supabase.from('push_tokens')
      .upsert({ token: JSON.stringify(sub), usuario_id: data.session.user.id, app: 'whatsapp' }, { onConflict: 'token' });
    if (error) throw new Error(error.message);
  }

  function convite(reg) {
    document.body.insertAdjacentHTML('beforeend', `<div id="wn" role="dialog" style="position:fixed;left:12px;right:12px;bottom:calc(84px + env(safe-area-inset-bottom));max-width:420px;margin:0 auto;z-index:50;background:#fff;color:#111b21;border-radius:14px;box-shadow:0 6px 24px rgba(0,0,0,.25);padding:14px;font:14px/1.4 -apple-system,sans-serif">
      <p id="wn-t" style="margin:0 0 10px">Ative as notificações para saber quando alguém precisar de você.</p>
      <button type="button" id="wn-sim" style="width:auto;margin:0 8px 0 0;padding:9px 18px;border:0;border-radius:9px;background:#008069;color:#fff;font-weight:700">Ativar</button>
      <button type="button" id="wn-nao" style="width:auto;margin:0;padding:9px 12px;border:0;background:none;color:#54656f">Agora não</button></div>`);
    const caixa = document.getElementById('wn');
    // a tela do WhatsApp esconde tudo o que não é dela; esta regra mantém o convite visível
    document.head.insertAdjacentHTML('beforeend', '<style>html body.wz-app>#wn#wn#wn#wn#wn#wn{display:block!important}</style>');
    document.getElementById('wn-nao').onclick = () => caixa.remove();
    document.getElementById('wn-sim').onclick = async () => {
      try {
        if (await Notification.requestPermission() !== 'granted') return caixa.remove();
        await salvar(reg);
        caixa.remove();
      } catch (e) { document.getElementById('wn-t').textContent = 'Não consegui ativar: ' + e.message; }
    };
  }

  registrar().then(async reg => {
    if (Notification.permission === 'default') return convite(reg);
    if (Notification.permission !== 'granted') return;
    try { await salvar(reg); } catch (e) { console.error('notificações:', e.message); convite(reg); }
  }).catch(e => console.error('notificações:', e.message));
})();
