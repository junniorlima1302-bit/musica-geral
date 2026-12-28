// Visual e facilidades no estilo WhatsApp. Carregado depois de conversas.js.
// Para voltar ao visual anterior, basta tirar a linha deste arquivo no whatsapp.html.
(function () {
  const $ = (id) => document.getElementById(id);
  if (!$('wz-barra')) return;
  const ico = (d, t = 22) => `<svg viewBox="0 0 24 24" width="${t}" height="${t}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const I = {
    conversa: 'M21 11.5a8.5 8.5 0 0 1-12.4 7.6L3 21l1.9-5.6A8.5 8.5 0 1 1 21 11.5Z',
    nova: 'M12 20H5l-2 1 .8-3.2A9 9 0 1 1 12 20ZM12 8v8M8 12h8',
    teste: 'M10 3h4M11 3v6l-6 10a1.5 1.5 0 0 0 1.3 2h11.400a1.500 1.500 0 0 0 1.300-2l-6-10V3M8 15h8',
    modelo: 'M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8ZM14 3v5h5M8 13h8M8 17h5',
    lupa: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM21 21l-4.300-4.300',
    emoji: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8 14s1.500 2 4 2 4-2 4-2M9 9.500h.010M15 9.500h.010',
    mais: 'M12 5v14M5 12h14',
    foto: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.500 9.500h.010',
    enviar: 'M3 20.500 21 12 3 3.500 3 10l12 2-12 2Z'
  };

  /* ───────── MENU LATERAL: ícone com nome ───────── */
  const barra = $('wz-barra');
  const nomes = { conversas: 'Conversas', contatos: 'Contatos', camp: 'Disparos', modelos: 'Modelos', config: 'Teste', menu: 'Menu' };
  barra.querySelector('[data-ir="modelos"]').insertAdjacentHTML('afterend', `<button type="button" data-ir="config" aria-label="Teste de envio">${ico(I.teste)}</button>`);
  barra.append(barra.querySelector('[data-ir="menu"]'));
  barra.querySelectorAll('button').forEach(b => b.insertAdjacentHTML('beforeend', `<span class="wv-rot">${nomes[b.dataset.ir]}</span>`));

  /* ───────── LISTA DE CONVERSAS ───────── */
  const wz = $('wz'), topo = wz.querySelector('.wz-topo'), busca = $('wz-busca').parentNode;
  topo.insertAdjacentHTML('beforeend', `<button type="button" id="wv-nova" title="Nova conversa" aria-label="Nova conversa">${ico(I.nova)}</button>`);
  busca.insertAdjacentHTML('afterbegin', ico(I.lupa, 18));
  busca.insertAdjacentHTML('afterend', '<div id="wv-filtros"><button type="button" data-f="todas" class="ativo">Todas</button><button type="button" data-f="respondeu">Responderam</button><button type="button" data-f="listas">Listas</button></div><p id="wv-nada" hidden></p>');
  $('wv-nova').onclick = () => { barra.querySelector('[data-ir="contatos"]').click(); $('busca-contato').focus(); };
  let filtro = 'todas';
  function filtrar() {
    let n = 0;
    $('wz-lista').querySelectorAll('.wz-item').forEach(i => {
      const some = filtro === 'listas' || (filtro === 'respondeu' && !i.querySelector('.wz-resp'));
      i.classList.toggle('wv-fora', some);
      if (!some) n++;
    });
    $('wz-transm').classList.toggle('wv-fora', filtro === 'respondeu');
    $('wz-lista').classList.toggle('wv-fora', filtro === 'listas');
    const vazio = filtro === 'respondeu' && !n ? 'Nenhuma resposta nova a disparo.'
      : filtro === 'listas' && !$('wz-transm').children.length ? 'Nenhuma lista. Crie em Disparos.' : '';
    $('wv-nada').textContent = vazio; $('wv-nada').hidden = !vazio;
  }
  $('wv-filtros').onclick = (e) => {
    const b = e.target.closest('[data-f]');
    if (!b) return;
    filtro = b.dataset.f;
    $('wv-filtros').querySelectorAll('button').forEach(x => x.classList.toggle('ativo', x === b));
    filtrar();
  };

  const cores = ['#d9fdd3|#1f7a46', '#e7defc|#5b3fb8', '#ffe2cf|#a8481a', '#d5ecff|#1466a8', '#ffdbe7|#ad2d5c', '#fff0bf|#8a6200'];
  function pintar(el, nome) {
    const s = String(nome || '');
    if (!s) return;
    const [fundo, letra] = cores[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % cores.length].split('|');
    el.style.setProperty('background', fundo, 'important'); el.style.setProperty('color', letra, 'important');
  }
  const pintarLista = () => { $('wz-lista').querySelectorAll('.wz-item').forEach(i => pintar(i.querySelector('.wz-foto'), i.querySelector('b').textContent)); filtrar(); };
  new MutationObserver(pintarLista).observe($('wz-lista'), { childList: true });
  new MutationObserver(filtrar).observe($('wz-transm'), { childList: true });

  /* ───────── TELA INICIAL (nenhuma conversa aberta) ───────── */
  const inicio = `<div class="wv-inicio">${ico(I.conversa, 64)}<h3>MG Conversas</h3><p>Escolha uma conversa ao lado para ler e responder.</p><p>Para falar com alguém pela primeira vez, toque no ícone <b>Nova conversa</b>.</p></div>`;

  /* ───────── CABEÇALHO DA CONVERSA ───────── */
  const nome = $('wz-nome');
  const titulo = document.createElement('div');
  titulo.className = 'wv-titulo';
  nome.before(titulo); titulo.append(nome);
  titulo.insertAdjacentHTML('beforeend', '<small id="wv-status"></small>');
  $('wz-cab').insertAdjacentHTML('beforeend', `<button type="button" id="wv-modelo" hidden>${ico(I.modelo, 18)}<span>Modelo</span></button>`);
  $('wv-modelo').onclick = () => $(!$('wz-opcoes').hidden ? 'wz-modelo' : 'wz-um').click();

  /* ───────── CAIXA DE DIGITAR ───────── */
  const linha = $('wz-linha'), texto = $('wz-texto'), clipe = $('wz-clipe'), emo = $('wz-emo');
  emo.innerHTML = ico(I.emoji, 24); clipe.innerHTML = ico(I.mais, 26);
  clipe.title = 'Anexar ou enviar modelo'; clipe.setAttribute('aria-label', clipe.title);
  $('wz-enviar').innerHTML = ico(I.enviar, 22); $('wz-enviar').setAttribute('aria-label', 'Enviar'); $('wz-enviar').title = 'Enviar';
  linha.insertAdjacentHTML('beforebegin', `<div id="wv-anexar" hidden>
    <button type="button" data-a="arquivo"><i style="background:#7f66ff">${ico(I.foto, 20)}</i>Foto ou PDF</button>
    <button type="button" data-a="modelo"><i style="background:#008069">${ico(I.modelo, 20)}</i>Modelo aprovado</button></div>`);
  clipe.onclick = (e) => { e.stopPropagation(); $('wv-anexar').hidden = !$('wv-anexar').hidden; $('wz-painel').hidden = true; };
  $('wv-anexar').onclick = (e) => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    $('wv-anexar').hidden = true;
    if (b.dataset.a === 'arquivo') $('wz-arquivo').click(); else $('wv-modelo').click();
  };
  document.addEventListener('click', (e) => { if (!e.target.closest('#wv-anexar,#wz-clipe')) $('wv-anexar').hidden = true; });
  // como no WhatsApp: microfone quando está vazio, enviar quando há texto
  const alternar = () => linha.classList.toggle('escrevendo', !!texto.value.trim());
  ['input', 'keyup'].forEach(e => texto.addEventListener(e, alternar));
  $('wz-painel').addEventListener('click', alternar);
  setInterval(alternar, 300); // o envio limpa o campo sem disparar evento

  /* ───────── estado da conversa aberta ───────── */
  function cabecalho() {
    const aberta = !$('wz-cab').hidden, lista = !$('wz-opcoes').hidden, pronto = !$('wz-rodape').hidden;
    const janela = pronto && !linha.hidden, fechada = pronto && !$('wz-um').hidden;
    const status = !aberta ? '' : lista ? 'Lista de transmissão' : janela ? 'Janela aberta · pode escrever' : fechada ? 'Janela fechada · envie um modelo' : pronto ? 'Não recebe mensagens' : '';
    if ($('wv-status').textContent !== status) $('wv-status').textContent = status;
    $('wv-status').classList.toggle('ok', janela && !lista);
    $('wv-modelo').hidden = !(aberta && (lista || janela || fechada));
    if (aberta) lista ? $('wz-foto').removeAttribute('style') : pintar($('wz-foto'), nome.textContent);
    if (!aberta) $('wv-anexar').hidden = true;
  }
  const obs = new MutationObserver(cabecalho);
  ['wz-cab', 'wz-rodape', 'wz-linha', 'wz-um', 'wz-opcoes'].forEach(id => obs.observe($(id), { attributes: true, attributeFilter: ['hidden'] }));
  obs.observe(nome, { childList: true });

  /* ───────── MENSAGENS: Hoje/Ontem e botões dos modelos ───────── */
  const msgs = $('wz-msgs');
  const dataBr = (d) => d.toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza', day: '2-digit', month: '2-digit', year: 'numeric' });
  function arrumar() {
    const centro = msgs.querySelector(':scope > .wz-centro');
    if (centro && centro.textContent === 'Selecione uma conversa.') { msgs.innerHTML = inicio; return; }
    const hoje = dataBr(new Date()), ontem = dataBr(new Date(Date.now() - 864e5));
    msgs.querySelectorAll('.wz-dia').forEach(d => { if (d.textContent === hoje) d.textContent = 'Hoje'; else if (d.textContent === ontem) d.textContent = 'Ontem'; });
    msgs.querySelectorAll('.wz-b.minha:not([data-bt])').forEach(b => {
      b.dataset.bt = '1';
      const html = b.innerHTML.replace(/\n\n((?:\[[^\]\n<]{1,25}\] ?)+)(?=<span class="wz-meta)/, (x, lista) =>
        `<span class="wv-botoes">${[...lista.matchAll(/\[([^\]]+)\]/g)].map(m => `<span>${m[1]}</span>`).join('')}</span>`);
      if (html !== b.innerHTML && !b.querySelector('audio')) { b.innerHTML = html; const bts = b.querySelector('.wv-botoes'); if (bts) b.append(bts); }
    });
  }
  new MutationObserver(arrumar).observe(msgs, { childList: true });
  arrumar();

  /* ───────── CONTATOS: foto com as iniciais ───────── */
  const contatos = $('contatos');
  function avatares() {
    contatos.querySelectorAll('.wa-contato').forEach(l => {
      if (l.querySelector('.wv-foto')) return;
      const n = l.querySelector('b').textContent;
      const a = Object.assign(document.createElement('span'), { className: 'wv-foto', textContent: n.trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase() });
      pintar(a, n); l.prepend(a);
    });
  }
  new MutationObserver(avatares).observe(contatos, { childList: true });

  pintarLista(); avatares(); cabecalho();

  /* ───────── ESTILO ───────── */
  const notas = encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" fill="none" stroke="#8a7a66" stroke-opacity=".13" stroke-width="1.5" stroke-linecap="round"><path d="M22 42V16l18-4v26M22 42a5 4 0 1 1-10 0 5 4 0 0 1 10 0ZM40 38a5 4 0 1 1-10 0 5 4 0 0 1 10 0ZM104 60c0-9 14-9 14 0 0 7-7 11-7 11s-7-4-7-11ZM64 112v-28c8 3 12 8 10 15M64 112a6 4 0 1 1-12 0 6 4 0 0 1 12 0ZM130 118l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1ZM18 120h22M29 109v34M112 18h24v18h-14l-8 7v-7h-2z"/></svg>');
  const F = 'html body.wz-app.wz-app';
  document.head.insertAdjacentHTML('beforeend', `<style id="wv-css">
  ${F}{--verde:#008069;--verde2:#00a884;--texto:#111b21;--cinza:#667781;--linha:#e9edef;--fundo:#f0f2f5;font-family:"Segoe UI",-apple-system,BlinkMacSystemFont,Roboto,Helvetica,Arial,sans-serif}
  .wv-fora{display:none!important}

  /* menu lateral */
  ${F} #wz-barra{width:76px;background:var(--fundo);border-right:1px solid #d1d7db;gap:4px;padding:10px 0}
  ${F} #wz-barra button{width:68px;height:56px;flex-direction:column;gap:4px;border-radius:12px;background:transparent;color:#54656f}
  ${F} #wz-barra button:hover{background:#e2e6e9;color:var(--texto)}
  ${F} #wz-barra button::after{display:none!important}
  ${F} #wz-barra button.ativo{background:#d8fdd2;color:#006653}
  ${F} #wz-barra button svg{background:none;width:22px;height:22px;padding:0}
  .wv-rot{font-size:11px;font-weight:600;line-height:1}
  ${F} #wz-barra .wz-num{top:2px;right:10px;background:#25d366;color:#fff}
  ${F} .admin-box{left:76px!important;padding:0 28px 32px!important}
  ${F} .admin-box.conversando{padding:0!important}

  /* lista de conversas */
  ${F} #wz{grid-template-columns:minmax(320px,400px) minmax(0,1fr)}
  ${F} #wz .wz-esq{background:#fff}
  ${F} #wz .wz-topo{justify-content:space-between;padding:14px 16px 8px;font-size:22px;color:var(--texto)}
  ${F} #wv-nova{display:flex;width:40px!important;height:40px;align-items:center;justify-content:center;border-radius:50%;padding:0!important}
  ${F} #wv-nova:hover{background:var(--fundo)}
  ${F} #wz .wz-busca{position:relative;padding:4px 12px 8px}
  ${F} #wz .wz-busca svg{position:absolute;left:26px;top:13px;color:var(--cinza);pointer-events:none}
  ${F} #wz .wz-busca input{border-radius:8px!important;padding:8px 14px 8px 46px!important;background:var(--fundo)!important;height:36px}
  #wv-filtros{display:flex;gap:8px;padding:0 12px 10px}
  ${F} #wv-filtros button{padding:5px 13px!important;border-radius:18px!important;background:var(--fundo)!important;font-size:13.5px;font-weight:600;color:#54656f}
  ${F} #wv-filtros button.ativo{background:#d8fdd2!important;color:#006653}
  #wv-nada{margin:0;padding:28px 20px;text-align:center;color:var(--cinza);font-size:14px}
  ${F} #wz-transm{border-bottom:1px solid var(--linha)}
  ${F} #wz .wz-item{gap:14px;padding:0 0 0 14px;border:0;height:72px;align-items:stretch}
  ${F} #wz .wz-item:hover{background:#f5f6f6} ${F} #wz .wz-item.ativo{background:var(--fundo)}
  ${F} #wz .wz-foto{width:49px;height:49px;align-self:center;font-weight:600;font-size:16px}
  ${F} #wz .wz-resumo{display:flex;flex-direction:column;justify-content:center;border-bottom:1px solid var(--linha);padding-right:4px}
  ${F} #wz .wz-resumo>b{font-size:16.5px;font-weight:500;color:var(--texto);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  ${F} #wz .wz-resumo small{font-size:14px;line-height:20px;color:var(--cinza)}
  ${F} #wz .wz-hora{align-self:stretch;border-bottom:1px solid var(--linha);margin-left:-14px;padding:15px 14px 0 14px;font-size:12px}
  ${F} #wz .wz-item:has(.wz-resp) .wz-hora{color:#1fa855;font-weight:700}
  ${F} #wz .wz-item:has(.wz-resp) .wz-hora::after{content:"";display:block;width:11px;height:11px;margin:9px 0 0 auto;border-radius:50%;background:#25d366}
  ${F} #wz .wz-resp{background:#d8fdd2;color:#006653;border-radius:5px;padding:0 6px;font-size:11.5px}

  /* conversa */
  ${F} #wz .wz-dir{background:#efeae2}
  ${F} #wz .wz-cab{min-height:59px;box-sizing:border-box;padding:8px 14px;background:var(--fundo);border-bottom:1px solid #d1d7db}
  ${F} #wz .wz-cab .wz-foto{width:40px;height:40px;font-size:14px}
  .wv-titulo{flex:1;min-width:0;display:flex;flex-direction:column}
  ${F} #wz-nome{font-size:16px;font-weight:600;color:var(--texto);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #wv-status{font-size:12.5px;color:var(--cinza);white-space:nowrap;overflow:hidden;text-overflow:ellipsis} #wv-status.ok{color:#008069}
  ${F} #wv-modelo{display:flex;align-items:center;gap:6px;flex:0 0 auto;padding:7px 12px!important;border:1px solid #cfd6da!important;border-radius:20px;background:#fff!important;color:var(--verde);font-weight:700;font-size:13px}
  ${F} #wv-modelo[hidden]{display:none}
  ${F} #wz .wz-msgs{background:#efeae2 url("data:image/svg+xml,${notas}");padding:14px 6%;gap:2px}
  .wv-inicio{margin:auto;max-width:380px;text-align:center;color:var(--cinza);font-size:14px;line-height:1.5}
  .wv-inicio svg{color:#9fb0b8;stroke-width:1.2} .wv-inicio h3{margin:12px 0 6px!important;color:#41525d;font-size:26px!important;font-weight:300!important;text-align:center!important}
  ${F} #wz .wz-dia{box-shadow:0 1px 1px rgba(11,20,26,.13);border-radius:8px;padding:5px 12px;font-size:12.5px;margin:10px 0 8px}
  ${F} #wz .wz-b{max-width:min(65%,560px);margin-top:2px;padding:6px 9px 7px;border-radius:8px;font-size:14.2px;line-height:19px;box-shadow:0 1px .5px rgba(11,20,26,.13)}
  ${F} #wz .wz-b.com{margin-bottom:16px}
  ${F} #wz .wz-b:not(.minha)+.wz-b.minha,${F} #wz .wz-b.minha+.wz-b:not(.minha),${F} #wz .wz-dia+.wz-b{margin-top:8px}
  ${F} #wz .wz-b:not(.minha):first-child,${F} #wz .wz-b.minha+.wz-b:not(.minha),${F} #wz .wz-dia+.wz-b:not(.minha){border-top-left-radius:0}
  ${F} #wz .wz-b.minha:first-child,${F} #wz .wz-b:not(.minha)+.wz-b.minha,${F} #wz .wz-dia+.wz-b.minha{border-top-right-radius:0}
  ${F} #wz .wz-b:not(.minha)+.wz-b:not(.minha)::before,${F} #wz .wz-b.minha+.wz-b.minha::before{display:none}
  ${F} #wz .wz-b:not(.minha):first-child::before,${F} #wz .wz-b.minha+.wz-b:not(.minha)::before,${F} #wz .wz-dia+.wz-b:not(.minha)::before{content:"";display:block;position:absolute;top:0;right:100%;border:solid transparent;border-width:0 8px 10px 0;border-top:0;border-right-color:#fff;border-bottom:10px solid transparent;border-width:0 8px 10px 0;border-style:solid;border-color:transparent #fff transparent transparent;border-top-color:#fff}
  ${F} #wz .wz-b.minha:first-child::before,${F} #wz .wz-b:not(.minha)+.wz-b.minha::before,${F} #wz .wz-dia+.wz-b.minha::before{content:"";display:block;position:absolute;top:0;left:100%;border-style:solid;border-width:0 0 10px 8px;border-color:#d9fdd3 transparent transparent transparent;border-top-width:10px;border-bottom-width:0}
  ${F} #wz .wz-b:not(.minha):first-child::before,${F} #wz .wz-b.minha+.wz-b:not(.minha)::before,${F} #wz .wz-dia+.wz-b:not(.minha)::before{border-width:10px 8px 0 0;border-color:#fff transparent transparent transparent}
  ${F} #wz .wz-meta{float:right;margin:6px 0 -5px 10px;font-size:11px;line-height:15px;white-space:nowrap}
  ${F} #wz .wz-meta .lida{color:#53bdeb}
  .wv-botoes{display:block;clear:both;margin:8px -9px -7px;white-space:normal}
  .wv-botoes span{display:block;text-align:center;padding:9px;border-top:1px solid rgba(11,20,26,.12);color:#027eb5;font-weight:600}

  /* caixa de digitar */
  ${F} #wz .wz-rodape{position:relative;padding:8px 12px;background:var(--fundo)}
  ${F} #wz .wz-linha{gap:6px}
  ${F} #wz #wz-emo,${F} #wz #wz-clipe,${F} #wz #wz-mic{display:flex;flex:0 0 42px;width:42px!important;height:42px;align-items:center;justify-content:center;padding:0!important;border-radius:50%!important;color:#54656f!important}
  ${F} #wz #wz-emo:hover,${F} #wz #wz-clipe:hover{background:#e2e6e9}
  ${F} #wz .wz-linha textarea{border-radius:8px!important;font-size:15px!important}
  ${F} #wz #wz-enviar{display:none;flex:0 0 42px;width:42px!important;min-width:42px;height:42px!important;padding:0!important;border-radius:50%!important;align-items:center;justify-content:center;font-size:0!important}
  ${F} #wz #wz-enviar::after{content:none}
  ${F} #wz .wz-linha.escrevendo #wz-enviar{display:flex}
  ${F} #wz .wz-linha.escrevendo #wz-mic{display:none}
  #wv-anexar{position:absolute;left:12px;bottom:100%;z-index:5;background:#fff;border-radius:14px;padding:8px;box-shadow:0 4px 18px rgba(11,20,26,.25);display:flex;flex-direction:column;min-width:210px}
  #wv-anexar[hidden]{display:none}
  ${F} #wv-anexar button{display:flex;align-items:center;gap:12px;width:100%!important;padding:9px 10px!important;border-radius:8px;font-size:15px;color:var(--texto);text-align:left}
  ${F} #wv-anexar button:hover{background:var(--fundo)}
  #wv-anexar i{display:flex;width:34px;height:34px;border-radius:50%;align-items:center;justify-content:center;color:#fff}
  ${F} #wz #wz-um,${F} #wz #wz-modelo:not([hidden]){border-radius:22px}

  /* janela "Enviar modelo" */
  /* precisa de 5 ids para vencer a regra que esconde tudo fora da caixa */
  body.wz-app>#wz-um-fundo#wz-um-fundo#wz-um-fundo#wz-um-fundo#wz-um-fundo.aberto{display:flex!important}
  #wz-um-fundo .wa-modal{border-radius:14px;font-family:inherit}
  ${F} #wz-um-fundo select,${F} #wz-um-fundo input[data-k]:not([type=hidden]){border:1px solid #d1d7db!important;border-radius:8px!important;background:#fff;font-size:15px!important}
  ${F} #um-previa{background:#d9fdd3!important;border-radius:8px 0 8px 8px!important;box-shadow:0 1px 1px rgba(11,20,26,.13);font-size:14px;line-height:1.45}
  ${F} #wz-um-fundo .wa-btn{background:var(--verde);border-color:var(--verde);border-radius:22px}
  ${F} #wz-um-fundo .wa-btn.sec{background:var(--fundo);border-color:var(--fundo);color:var(--texto)}

  /* demais telas: mesmo cabeçalho e cartões */
  ${F} .admin-box>h2{position:sticky;top:0;z-index:4;margin:0 -28px 18px!important;padding:17px 28px!important;background:#fff!important;border-bottom:1px solid #d1d7db!important;font-size:20px!important;font-weight:700!important;color:var(--texto)!important}
  ${F} #aba-contatos,${F} #aba-com,${F} #aba-config{max-width:900px;margin:0 auto}
  ${F} #busca-contato{border:0!important;border-radius:10px!important;background:#fff!important;height:42px;box-shadow:0 1px 2px rgba(11,20,26,.1)}
  ${F} #contatos{border:0;border-radius:12px;box-shadow:0 1px 3px rgba(11,20,26,.08)}
  ${F} .wa-contato{grid-template-columns:46px minmax(0,1.4fr) minmax(0,1fr) auto auto;gap:12px;padding:11px 16px}
  .wv-foto{display:flex;width:46px;height:46px;border-radius:50%;align-items:center;justify-content:center;font-weight:600}
  ${F} .wa-contato b{font-size:15.5px;font-weight:600} ${F} .wa-contato small{color:var(--cinza);font-size:13px}
  ${F} .wa-contato .wa-btn{border-radius:20px!important}
  ${F} .wa-card,${F} .cp-card{border-radius:12px}

  @media(min-width:801px){${F}.wz-menu .admin-box{left:296px!important}}
  ${F} .wa-chips button{border-radius:18px!important}
  ${F} .wa-chips button.ativo{background:#d8fdd2!important;border-color:#d8fdd2!important;color:#006653!important}

  @media(max-width:800px){
    ${F} #wz-barra{left:0;right:0;top:auto;bottom:0;width:auto;height:calc(64px + env(safe-area-inset-bottom));padding:4px 2px env(safe-area-inset-bottom);border:0;border-top:1px solid var(--linha);background:#fff;gap:0}
    ${F} #wz-barra button{flex:1;width:auto;min-width:0;height:56px;background:none}
    ${F} #wz-barra button[data-ir]::after{content:none!important}
    ${F} #wz-barra button.ativo svg{background:#d8fdd2;border-radius:14px;width:52px;height:28px;padding:3px 14px;box-sizing:border-box}
    ${F} #wz-barra .wz-num{top:0;right:calc(50% - 26px)}
    ${F} .admin-box{left:0!important;bottom:calc(64px + env(safe-area-inset-bottom));padding:0 12px 20px!important}
    ${F} .admin-box.conversando{padding:0!important}
    ${F}:has(.conversando #wz.aberta) .admin-box{bottom:0}
    ${F} .admin-box>h2{margin:0 -12px 14px!important;padding:14px 16px!important}
    ${F}.wz-menu #wz-barra{left:220px;right:-220px}
    ${F}.wz-menu .admin-box{left:220px!important;right:-220px}
    ${F} #wz{grid-template-columns:100%}
    ${F} #wz .wz-busca input{font-size:16px!important}
    ${F} #wz .wz-msgs{padding:10px 14px}
    ${F} #wz .wz-b{max-width:85%;font-size:15.5px;line-height:21px}
    ${F} #wz .wz-rodape{padding:6px 6px calc(6px + env(safe-area-inset-bottom))}
    ${F} #wz .wz-linha{gap:2px}
    ${F} #wz #wz-emo,${F} #wz #wz-clipe{flex-basis:38px;width:38px!important}
    ${F} #wz .wz-linha textarea{font-size:16px!important;border-radius:21px!important}
    ${F} #wv-modelo span{display:none}
    ${F} #wv-modelo{width:40px!important;height:40px;justify-content:center;padding:0!important}
    ${F} .wa-contato{grid-template-columns:46px 1fr 1fr}
    ${F} .wa-contato .wa-campo{grid-column:1/-1}
    ${F} .wa-contato>div:nth-of-type(1){grid-column:2/-1}
    ${F} .wa-contato [data-salvar]{grid-column:1/3}
  }
  </style>`);
})();
