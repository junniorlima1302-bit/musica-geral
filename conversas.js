// Campo do modelo que recebe o nome de cada contato: sozinho no que vem depois de "Oi,", ou no que for marcado.
(function () {
  const guardado = () => { try { return JSON.parse(localStorage.getItem('wz-campo-nome')) || {}; } catch (e) { return {}; } };
  const saudacao = /(?:^|[^\p{L}])(?:oi|olá|ola|bom dia|boa tarde|boa noite|querid[oa])[\s,!*_]*\{\{\s*(\w+)\s*\}\}/iu;
  window.wzCamposModelo = function (modelo, texto, chaves, rotulo, estilo) {
    const cumprimentado = (texto.match(saudacao) || [])[1];
    const padrao = (k) => k === 'nome' || (cumprimentado ? k === cumprimentado : k === '1' && !!modelo && !modelo.name.startsWith('mg_escala'));
    const salvo = guardado()[modelo?.name] || {};
    return chaves.map(k => {
      const e = document.createElement('i'); e.textContent = k; const n = e.innerHTML.replace(/"/g, '&quot;');
      const nome = salvo[k] ?? padrao(k);
      return `<div style="margin-top:8px"><label style="display:block">${rotulo(k) || 'Campo {{' + n + '}}'}
        <input data-k="${n}" value="${nome ? '{{nome}}' : ''}" ${nome ? 'type="hidden"' : ''} style="${estilo}"></label>
        <label style="display:flex;align-items:center;gap:6px;font-weight:400;font-size:13px">
        <input type="checkbox" data-nome="${n}" data-modelo="${(modelo?.name || '').replace(/"/g, '')}" ${nome ? 'checked' : ''} style="width:auto;margin:0">
        Nome do contato (entra sozinho)</label></div>`;
    }).join('');
  };
  document.addEventListener('input', (ev) => {
    const c = ev.target;
    if (!c.dataset || c.dataset.nome === undefined) return;
    const campo = c.closest('div').querySelector('input[data-k]');
    campo.type = c.checked ? 'hidden' : 'text'; campo.value = c.checked ? '{{nome}}' : '';
    const tudo = guardado(); (tudo[c.dataset.modelo] ||= {})[c.dataset.nome] = c.checked;
    try { localStorage.setItem('wz-campo-nome', JSON.stringify(tudo)); } catch (e) {}
  }, true);
})();

// Aba "Conversas" (estilo WhatsApp Web). Os dados vêm de /api/whatsapp.
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // mostra *negrito*, _itálico_, ~riscado~, `código` e links como no WhatsApp
  const zap = (t) => {
    const guardados = [];
    const guardar = (h) => `\u0000${guardados.push(h) - 1}\u0000`;
    let s = esc(t)
      .replace(/```([\s\S]+?)```|`([^`\n]+)`/g, (_, a, b) => guardar(`<code>${a || b}</code>`))
      .replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)\]*_~]/g, (u) => guardar(`<a href="${u}" target="_blank" rel="noopener">${u}</a>`));
    for (const [sinal, tag] of [['\\*', 'b'], ['_', 'i'], ['~', 's']]) {
      s = s.replace(new RegExp(`(^|[^\\p{L}\\p{N}])${sinal}(?=\\S)([^\\n]*?\\S)${sinal}(?![\\p{L}\\p{N}])`, 'gmu'), `$1<${tag}>$2</${tag}>`);
    }
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => guardados[i]);
  };
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const fmt = (d, o) => d ? new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Fortaleza', ...o }) : '';
  const hora = (d) => fmt(d, { hour: '2-digit', minute: '2-digit' });
  const dia = (d) => fmt(d, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const iniciais = (n) => String(n).trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase();
  let msgs = [], citada = null, conversas = [], atual = null, desenhado = '', enviando = false;
  let listas = [], membros = [], atualLista = null;

  // ambiente próprio do WhatsApp: ocupa a janela toda, sem o menu do sistema
  const caixa = document.querySelector('.admin-box');
  document.body.append(caixa, $('modal'));
  document.body.classList.add('wz-app');
  const svg = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  const item = (id, nome, d) => `<button type="button" data-ir="${id}" aria-label="${nome}">${svg(d)}</button>`;
  document.body.insertAdjacentHTML('afterbegin', '<nav id="wz-barra">' +
    item('menu', 'Menu do sistema', 'M4 7h16M4 12h16M4 17h16') +
    item('conversas', 'Conversas', 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z') +
    item('contatos', 'Contatos', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21a7 7 0 0 1 14 0M16 4a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 4 6') +
    item('camp', 'Disparos', 'M22 3 11 14M22 3l-7 18-4-7-7-4Z') +
    item('modelos', 'Modelos da Meta', 'M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8ZM14 3v5h5M8 13h8M8 17h5') + '<i></i>' +
    '</nav>');
  document.head.insertAdjacentHTML('beforeend', `<style>
    body.wz-app{margin:0;overflow:hidden;background:#f0f2f5;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
    body.wz-app>*:not(.admin-box):not(#wz-barra):not(#modal):not(#wz-menu-reac):not(#wz-menu-lista):not(script){display:none!important}
    #wz-barra{position:fixed;left:0;top:0;bottom:0;width:64px;box-sizing:border-box;z-index:10;display:flex;flex-direction:column;align-items:center;gap:8px;padding:14px 0;background:#111b21}
    #wz-barra i{flex:1}
    #wz-barra button{width:44px;height:44px;margin:0;padding:0;display:flex;align-items:center;justify-content:center;border:0;border-radius:12px;background:transparent;color:#aebac1;cursor:pointer}
    #wz-barra button:hover{background:#202c33;color:#fff}
    #wz-barra button.ativo{background:#00a884;color:#fff}
    #wz-barra button{position:relative}
    #wz-barra .wz-num{position:absolute;top:-2px;right:-4px;min-width:19px;height:19px;box-sizing:border-box;padding:0 5px;border-radius:10px;background:#e5484d;color:#fff;font:700 11px/19px -apple-system,BlinkMacSystemFont,sans-serif;text-align:center;pointer-events:none}
    #wz-barra .wz-num[hidden]{display:none}
    @media(max-width:800px){#wz-barra .wz-num{right:calc(50% - 30px)}}
    @media(min-width:801px){#wz-barra button:hover::after,#wz-barra button:focus-visible::after{content:attr(aria-label);position:absolute;left:52px;top:50%;transform:translateY(-50%);white-space:nowrap;background:#111b21;color:#fff;font:600 13px/1 -apple-system,BlinkMacSystemFont,sans-serif;padding:8px 10px;border-radius:8px;box-shadow:0 2px 10px rgba(0,0,0,.25);pointer-events:none}}
    body.wz-app .admin-box{position:fixed!important;top:0;bottom:0;right:0;left:64px;width:auto!important;max-width:none!important;margin:0!important;padding:24px 28px!important;box-sizing:border-box;overflow:auto;border:0!important;border-radius:0!important;box-shadow:none!important;background:#f0f2f5!important;text-align:left}
    body.wz-app .admin-box.conversando{padding:0!important;overflow:hidden}
    body.wz-app .admin-box>.btn-voltar,body.wz-app .wa-topo,body.wz-app .admin-box.conversando>h2{display:none!important}
    body.wz-app .admin-box>h2{margin:0 0 18px!important;padding:0!important;border:0!important;text-align:left!important;font-size:22px!important}
    body.wz-app .admin-box>h2::after{display:none}
    body.wz-app .admin-box .wa-btn:not(.sec):not(.perigo){background:#008069!important;border-color:#008069!important}
    body.wz-app .admin-box.conversando{display:flex;flex-direction:column}
    #aba-conversas{flex:1;min-height:0}
    #wz{height:100%;min-height:0;border:0;border-radius:0;grid-template-columns:minmax(290px,30%) 1fr;grid-template-rows:100%}
    #wz .wz-topo{display:flex;align-items:center;padding:16px 16px 6px;font-size:21px}
    #wz .wz-busca{border:0}
    #wz .wz-busca input{width:100%!important;box-sizing:border-box;margin:0!important;border:0!important;border-radius:20px!important;background:#f0f2f5!important;padding:9px 16px!important;font-size:14px!important}
    #wz button{width:auto!important;margin:0!important;min-height:0;box-shadow:none;cursor:pointer;border:0;background:transparent;color:#54656f}
    #wz .wz-foto{background:#d1f4ec;color:#008069}
    #wz .wz-cab{min-height:40px}
    #wz .wz-linha{align-items:center}
    #wz .wz-linha textarea{flex:1;box-sizing:border-box;margin:0!important;height:42px;min-height:0!important;max-height:130px;resize:none;border:0!important;border-radius:21px!important;padding:11px 16px!important;font:14px/20px inherit;background:#fff!important}
    #wz .wz-resp{display:inline-block;background:#e5484d;color:#fff;border-radius:8px;padding:1px 7px;font-size:11px;font-weight:700}
    #wz #wz-enviar{background:#008069!important;border:0!important;color:#fff!important;border-radius:21px;height:42px;padding:0 20px!important}
    #wz #wz-clipe{font-size:20px;padding:6px!important}
    #wz .wz-volta{display:none;font-size:22px}
    #wz .wz-msgs{background:#efeae2}
    @media(max-width:800px){#wz{grid-template-columns:100%}#wz .wz-volta{display:block}#wz-barra{width:52px}body.wz-app .admin-box{left:52px;padding:16px 12px!important}}
    /* menu do sistema: fica escondido e abre ao lado, pelo ☰ da coluna preta */
    html .sb-abrir-desk.sb-abrir-desk,html .sidebar-topbar.sidebar-topbar,html .sidebar-overlay.sidebar-overlay,html .sb-recolher.sb-recolher{display:none!important}
    html body.wz-app.wz-app~aside.sidebar-admin{top:0;width:220px;transform:translateX(-100%)!important}
    html body.wz-app.wz-menu~aside.sidebar-admin{transform:none!important}
    #wz-barra,body.wz-app .admin-box{transition:left .3s ease}
    body.wz-app.wz-menu #wz-barra{left:220px}
    body.wz-app.wz-menu .admin-box{left:284px!important}
    /* celular: style.css e gestao.css impõem largura e margem na caixa e a tela estourava */
    html body.wz-app.wz-app .admin-box{width:auto!important;max-width:none!important;margin:0!important}
    html body.wz-app.wz-app .admin-box.conversando{padding:0!important}
    @media(max-width:800px){
      html body.wz-app.wz-menu .admin-box{right:-220px;left:272px!important}
      #wz .wz-busca input,#wz .wz-linha textarea{font-size:16px!important}
    }
  </style>`);
  const TITULOS = { conversas: 'Conversas', com: 'Disparos', contatos: 'Contatos', config: 'Configurações e teste', camp: 'Disparos', modelos: 'Modelos da Meta' };
  function marcar(v) {
    caixa.classList.toggle('conversando', v === 'conversas');
    caixa.querySelector('h2').textContent = TITULOS[v];
    $('wz-barra').querySelectorAll('button').forEach(b => b.classList.toggle('ativo', b.dataset.ir === (v === 'com' ? 'camp' : v)));
    const abas = $('dp-abas');
    if (abas) { abas.hidden = v !== 'camp' && v !== 'com'; abas.querySelectorAll('button').forEach(b => b.classList.toggle('ativo', b.dataset.dp === v)); }
  }
  marcar('conversas');
  $('wz').querySelector('.wz-esq').insertAdjacentHTML('afterbegin', '<div class="wz-topo"><b>Conversas</b></div>');
  $('wz-texto').insertAdjacentHTML('beforebegin',
    '<button type="button" id="wz-clipe" title="Anexar imagem ou PDF">📎</button><input type="file" id="wz-arquivo" accept="image/jpeg,image/png,application/pdf" hidden>');

  async function subir(f) {
    const imagem = /^image\/(jpeg|png)$/.test(f.type);
    if (!imagem && f.type !== 'application/pdf') throw new Error('Anexe JPG, PNG ou PDF');
    if (f.size > (imagem ? 5 : 16) * 1024 * 1024) throw new Error(imagem ? 'Imagem acima de 5 MB' : 'PDF acima de 16 MB');
    const caminho = crypto.randomUUID() + (imagem ? (f.type === 'image/png' ? '.png' : '.jpg') : '.pdf');
    const { error } = await supabase.storage.from('whatsapp').upload(caminho, f, { contentType: f.type });
    if (error) throw new Error('Falha ao enviar o anexo: ' + error.message);
    return { tipo: imagem ? 'image' : 'document', nome: f.name, url: supabase.storage.from('whatsapp').getPublicUrl(caminho).data.publicUrl };
  }

  window.wzApi = api; window.wzSubir = subir;
  async function api(acao, dados) {
    const { data } = await supabase.auth.getSession();
    const r = await fetch('/api/whatsapp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (data.session ? data.session.access_token : '') },
      body: JSON.stringify({ acao, ...(dados || {}) })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.erro || 'Erro ' + r.status);
    return j;
  }

  function desenharLista() {
    const t = norm($('wz-busca').value);
    $('wz-lista').innerHTML = conversas.filter(c => norm(c.nome).includes(t)).map(c => `
      <div class="wz-item ${c.membro_id === atual ? 'ativo' : ''}" data-id="${esc(c.membro_id)}">
        <span class="wz-foto">${esc(iniciais(c.nome))}</span>
        <span class="wz-resumo"><b>${esc(c.nome)}</b><small>${respondeu(c) ? '<span class="wz-resp">Respondeu ao disparo</span> ' : ''}${c.minha ? 'Você: ' : ''}${c.ultima === '[audio]' ? '🎤 Áudio' : zap(c.ultima).replace(/<[^>]+>/g, '')}</small></span>
        <span class="wz-hora">${c.quando ? (dia(c.quando) === dia(Date.now()) ? hora(c.quando) : fmt(c.quando, { day: '2-digit', month: '2-digit' })) : ''}</span>
      </div>`).join('') || '<div class="wz-centro">Nenhum contato com telefone.</div>';
  }

  // só resposta a disparo sinaliza; some quando a conversa é aberta (neste aparelho)
  let vistos = {};
  try { vistos = JSON.parse(localStorage.getItem('wz-vistos')) || {}; } catch (e) {}
  const respondeu = (c) => !!c.aviso && c.aviso > (vistos[c.membro_id] || '') && Date.now() - new Date(c.aviso) < 7 * 24 * 3600 * 1000;
  function marcarVisto(id) {
    const c = conversas.find(x => x.membro_id === id);
    if (!c || !respondeu(c)) return;
    vistos[id] = c.aviso;
    try { localStorage.setItem('wz-vistos', JSON.stringify(vistos)); } catch (e) {}
    contarPendentes();
  }

  // número de conversas com resposta a disparo ainda não vista
  function contarPendentes() {
    const n = conversas.filter(respondeu).length;
    const botao = $('wz-barra').querySelector('[data-ir="conversas"]');
    let bola = botao.querySelector('.wz-num');
    if (!bola) botao.appendChild(bola = Object.assign(document.createElement('span'), { className: 'wz-num' }));
    bola.textContent = n > 99 ? '99+' : n;
    bola.hidden = !n;
    botao.setAttribute('aria-label', n ? `Conversas (${n} com resposta a disparo)` : 'Conversas');
    // ícone do app instalado (Dock/tela inicial), onde o navegador permitir
    if (navigator.setAppBadge) (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
  }

  async function carregarLista() {
    try {
      const d = await api('conversas');
      conversas = d.conversas; listas = d.listas || []; membros = d.membros || [];
      if (atualLista && !listas.includes(atualLista)) fecharTransmissao();
      // conversa que já está aberta na tela conta como vista
      if (atual && !document.hidden && !$('aba-conversas').hidden && $('wz').classList.contains('aberta')) marcarVisto(atual);
      desenharListas(); desenharLista(); contarPendentes();
    }
    catch (e) { $('wz-lista').innerHTML = `<div class="wz-centro">${esc(e.message)}</div>`; }
  }

  const marca = (m) => m.status === 'falhou' ? '<span class="falha">falhou</span>'
    : m.status === 'lida' ? '<span class="lida">✓✓</span>' : m.status === 'entregue' ? '✓✓' : '✓';

  async function carregarConversa() {
    const id = atual;
    if (!id) return;
    let d;
    try { d = await api('conversa', { membro_id: id }); }
    catch (e) { if (id === atual) $('wz-msgs').innerHTML = `<div class="wz-centro">${esc(e.message)}</div>`; desenhado = ''; return; }
    if (id !== atual) return;

    $('wz-rodape').hidden = false;
    const pode = d.janela && !d.optout;
    $('wz-linha').hidden = !pode;
    $('wz-um').hidden = d.janela || d.optout;
    $('wz-aviso').textContent = pode ? '' : d.optout ? 'Esta pessoa pediu para não receber mensagens.'
      : 'Passaram 24h desde a última mensagem da pessoa. Envie um modelo aprovado.';

    msgs = d.mensagens;
    const chave = id + pode + JSON.stringify(d.mensagens);
    if (chave === desenhado) return; // nada mudou: não mexe na rolagem
    desenhado = chave;
    const caixa = $('wz-msgs');
    let ultimoDia = '';
    const noFim = !caixa.querySelector('.wz-b') || caixa.scrollHeight - caixa.scrollTop - caixa.clientHeight < 80;
    caixa.innerHTML = d.mensagens.map(m => {
      const sep = dia(m.quando) !== ultimoDia ? `<div class="wz-dia">${ultimoDia = dia(m.quando)}</div>` : '';
      const anexos = (m.anexos || []).map(a => a.tipo === 'audio' ? tocador(a) : a.tipo === 'image' ? `<img src="${esc(a.url)}" alt="${esc(a.nome)}">`
        : `<a href="${esc(a.url)}" target="_blank" rel="noopener">📎 ${esc(a.nome)}</a><br>`).join('');
      const q = m.responde_a && d.mensagens.find(x => x.id === m.responde_a);
      const cita = q ? `<div class="wz-cita">${zap(q.texto.slice(0, 120))}</div>` : '';
      const acoes = pode && m.id ? `<span class="wz-acoes" data-m="${esc(m.id)}"><button type="button" data-citar title="Responder">↩</button><button type="button" data-reagir title="Reagir">☺</button></span>` : '';
      const reag = (m.reacoes || []).length ? `<span class="wz-reac">${esc(m.reacoes.join(' '))}</span>` : '';
      return `${sep}<div class="wz-b ${m.minha ? 'minha' : ''} ${reag ? 'com' : ''}">${acoes}${cita}${anexos}${m.audio ? `<audio controls data-midia="${esc(m.audio)}" style="display:block;width:240px;max-width:100%"></audio>` : zap(m.texto)}<span class="wz-meta" title="${esc(m.erro || '')}">${hora(m.quando)} ${m.minha ? marca(m) : ''}</span>${reag}</div>`;
    }).join('') || '<div class="wz-centro">Nenhuma mensagem ainda.</div>';
    caixa.querySelectorAll('audio[data-midia]').forEach(ligarAudio);
    if (noFim) caixa.scrollTop = caixa.scrollHeight;
  }

  // cada áudio recebido é baixado uma vez e reaproveitado
  const baixados = new Map();
  async function ligarAudio(el) {
    const id = el.dataset.midia;
    if (!baixados.has(id)) baixados.set(id, api('midia', { id }).then(async (r) =>
      URL.createObjectURL(await (await fetch(`data:${r.tipo};base64,${r.dados}`)).blob())));
    try { el.src = await baixados.get(id); }
    catch (e) { baixados.delete(id); el.replaceWith('🎤 Áudio não disponível'); }
  }

  const tocador = (a) => `<audio controls preload="metadata" src="${esc(a.url)}" style="display:block;width:240px;max-width:100%"></audio>`;

  /* ───────── LISTAS DE TRANSMISSÃO ───────── */
  const daLista = (n) => membros.filter(m => m.listas.includes(n));
  function desenharListas() {
    const t = norm($('wz-busca').value);
    $('wz-transm').innerHTML = listas.filter(n => norm(n).includes(t)).map(n => `
      <div class="wz-item ${n === atualLista ? 'ativo' : ''}" data-lista="${esc(n)}">
        <span class="wz-foto">📢</span>
        <span class="wz-resumo"><b>${esc(n)}</b><small>Lista de transmissão · ${daLista(n).length} pessoa(s) · ${daLista(n).filter(m => m.janela).length} com janela aberta</small></span>
      </div>`).join('');
  }

  async function carregarTransmissao() {
    const nome = atualLista;
    if (!nome) return;
    let envios;
    try { envios = (await api('lista_historico', { nome })).envios; }
    catch (e) { if (nome === atualLista) $('wz-msgs').innerHTML = `<div class="wz-centro">${esc(e.message)}</div>`; desenhado = ''; return; }
    if (nome !== atualLista) return;
    const pessoas = daLista(nome);
    const chave = 'lista:' + nome + JSON.stringify([envios, pessoas.map(m => [m.id, m.janela])]);
    if (chave === desenhado) return;
    desenhado = chave;
    let ultimoDia = '';
    $('wz-msgs').innerHTML = `<div class="wz-dia">${esc(pessoas.map(m => (m.janela ? '🟢 ' : '⚪ ') + m.nome).join(' · ') || 'Lista sem pessoas. Use o ⋮ para adicionar.')}</div>` +
      envios.map(e => {
        const sep = dia(e.quando) !== ultimoDia ? `<div class="wz-dia">${ultimoDia = dia(e.quando)}</div>` : '';
        const anexos = e.anexos.map(a => a.tipo === 'audio' ? tocador(a) : `<a href="${esc(a.url)}" target="_blank" rel="noopener">📎 ${esc(a.nome)}</a><br>`).join('');
        const situacao = e.status === 'agendada' ? 'agendada' : e.status === 'cancelada' ? 'cancelada' : `enviada para ${e.enviadas} de ${e.total}`;
        return `${sep}<div class="wz-b minha" data-envio="${esc(e.id)}" title="Ver quem recebeu">${anexos}${zap(e.texto)}<span class="wz-meta">${hora(e.quando)} · ${situacao}</span></div>`;
      }).join('');
    $('wz-msgs').scrollTop = $('wz-msgs').scrollHeight;
  }

  function abrirTransmissao(nome) {
    descartarAudio();
    atual = null; atualLista = nome; desenhado = ''; citar(null); $('wz-um').hidden = true;
    $('wz').classList.add('aberta');
    $('wz-cab').hidden = false;
    $('wz-nome').textContent = nome;
    $('wz-foto').textContent = '📢';
    $('wz-opcoes').hidden = $('wz-modelo').hidden = false;
    $('wz-rodape').hidden = false; $('wz-linha').hidden = false;
    $('wz-aviso').textContent = 'Texto livre só chega a quem escreveu nas últimas 24h.';
    $('wz-texto').value = '';
    $('wz-msgs').innerHTML = '<div class="wz-centro">Carregando...</div>';
    desenharListas(); desenharLista(); carregarTransmissao();
  }
  function fecharTransmissao() {
    atualLista = null; desenhado = '';
    $('wz').classList.remove('aberta');
    $('wz-cab').hidden = true; $('wz-rodape').hidden = true;
    $('wz-msgs').innerHTML = '<div class="wz-centro">Selecione uma conversa.</div>';
    desenharListas();
  }

  // mostra o balão na hora, enquanto o envio acontece; se falhar, devolve o texto
  function pendente(texto, digitado) {
    const b = document.createElement('div');
    b.className = 'wz-b minha';
    b.textContent = texto;
    b.insertAdjacentHTML('beforeend', '<span class="wz-meta">🕓 enviando…</span>');
    $('wz-msgs').append(b);
    $('wz-msgs').scrollTop = $('wz-msgs').scrollHeight;
    $('wz-texto').value = ''; $('wz-texto').style.height = '42px';
    return () => { b.remove(); if (!$('wz-texto').value) $('wz-texto').value = digitado; };
  }

  async function transmitir(arquivo) {
    const nome = atualLista, digitado = $('wz-texto').value.trim();
    const mensagem = digitado || (arquivo ? '📎 ' + arquivo.name : '');
    if (!mensagem || enviando) return;
    enviando = true; $('wz-enviar').disabled = true;
    const desfazer = pendente(mensagem, digitado);
    try {
      const filtro = { tipo: 'grupo', grupo: nome };
      const d = (await api('previa', { filtro })).destinatarios;
      const recebem = d.filter(x => x.tem_telefone && !x.optout && x.janela).length;
      if (!recebem) throw new Error('Ninguém desta lista escreveu nas últimas 24h. Use o botão "Enviar modelo aprovado".');
      {
        const r = await api('criar', {
          tipo: 'personalizada', titulo: 'Transmissão — ' + nome, modo: 'texto', mensagem, filtro,
          anexos: arquivo ? [await subir(arquivo)] : [], contexto: {}
        });
        desenhado = '';
        if (r.restam) alert(`Enviando. Faltam ${r.restam}, o agendador conclui.`);
        await carregarTransmissao(); carregarLista();
      }
    } catch (e) { desfazer(); alert(e.message); }
    enviando = false; $('wz-enviar').disabled = false;
  }

  function abrir(id) {
    // contato sem conversa ainda (aberto pela tela Contatos) vem da lista de membros
    const c = conversas.find(x => x.membro_id === id) || membros.find(x => x.id === id && x.telefone);
    if (!c) return;
    descartarAudio();
    atualLista = null; $('wz-opcoes').hidden = $('wz-modelo').hidden = true; desenharListas();
    atual = id; desenhado = ''; citar(null); $('wz-um').hidden = true;
    $('wz').classList.add('aberta');
    $('wz-cab').hidden = false;
    $('wz-nome').textContent = c.nome;
    $('wz-foto').textContent = iniciais(c.nome);
    $('wz-rodape').hidden = true;
    $('wz-texto').value = '';
    $('wz-msgs').innerHTML = '<div class="wz-centro">Carregando...</div>';
    marcarVisto(id); desenharLista(); carregarConversa();
  }

  // botão "Mensagem" da tela de Contatos
  window.wzAbrirConversa = async (id) => {
    $('wz-barra').querySelector('[data-ir="conversas"]').click();
    $('wz-busca').value = '';
    await carregarLista();
    abrir(String(id));
  };

  async function enviar(arquivo) {
    if (atualLista) return transmitir(arquivo);
    const digitado = $('wz-texto').value.trim(), id = atual;
    const mensagem = digitado || (arquivo ? '📎 ' + arquivo.name : '');
    if (!mensagem || !id || enviando) return;
    enviando = true; $('wz-enviar').disabled = true;
    const desfazer = pendente(mensagem, digitado);
    try {
      const nome = (conversas.find(x => x.membro_id === id) || membros.find(x => x.id === id) || {}).nome;
      if (!arquivo) await api('responder', { membro_id: id, texto: mensagem, responde_a: citada });
      else await api('criar', {
        tipo: 'personalizada', titulo: 'Conversa — ' + nome, modo: 'texto', mensagem,
        contexto: { chat: true }, anexos: arquivo ? [await subir(arquivo)] : [], filtro: { tipo: 'pessoas', ids: [id] }
      });
      desenhado = ''; citar(null);
      await carregarConversa(); carregarLista();
    } catch (e) { desfazer(); alert(e.message); }
    enviando = false; $('wz-enviar').disabled = false;
  }

  /* ───────── ÁUDIO ───────── */
  // formatos que o WhatsApp aceita (WebM, o padrão de alguns navegadores, não serve)
  const FORMATOS = ['audio/mp4;codecs=mp4a.40.2', 'audio/ogg;codecs=opus', 'audio/mp4'];
  let gravador = null, gravacao = null, relogio = null, pedindoMic = false;
  $('wz-enviar').insertAdjacentHTML('beforebegin', '<button type="button" id="wz-mic" title="Gravar áudio" aria-label="Gravar áudio"><svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path d="M12 14.5a3.5 3.5 0 0 0 3.500-3.500V5.500a3.5 3.500 0 0 0-7 0V11a3.500 3.500 0 0 0 3.500 3.500z"/><path d="M18.500 11a1 1 0 0 0-2 0 4.500 4.500 0 0 1-9 0 1 1 0 0 0-2 0 6.500 6.500 0 0 0 5.500 6.420V20.500a1 1 0 0 0 2 0v-3.080A6.500 6.500 0 0 0 18.500 11z"/></svg></button>');
  $('wz-linha').insertAdjacentHTML('beforebegin', '<div id="wz-grav" hidden><span id="wz-tempo" aria-live="polite"></span><audio id="wz-ouvir" controls hidden></audio>' +
    '<button type="button" id="wz-apagar-audio">Apagar</button><button type="button" id="wz-parar">Parar</button><button type="button" id="wz-mandar" hidden>Enviar áudio</button></div>');
  document.head.insertAdjacentHTML('beforeend', `<style>
    #wz #wz-mic{display:flex;align-items:center;justify-content:center;width:42px;min-width:42px;height:42px;padding:0!important;border:0!important;border-radius:50%!important;background:transparent!important;color:#54656f!important;flex:0 0 auto;cursor:pointer}
    #wz #wz-mic:hover{background:#e9edef!important}
    #wz-grav{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:8px;padding:8px 10px;background:#fff;border-radius:12px}
    #wz-grav[hidden],#wz #wz-grav [hidden]{display:none}
    #wz-tempo{font-size:14px;color:#b42318;font-weight:700;margin-right:auto}
    #wz-ouvir{height:36px;flex:1;min-width:180px}
    #wz #wz-grav button{padding:8px 14px!important;border-radius:18px!important;background:#f0f2f5!important;color:#111b21!important;font-weight:700}
    #wz #wz-grav #wz-mandar{background:#008069!important;color:#fff!important}
  </style>`);

  function descartarAudio() {
    clearInterval(relogio);
    if (gravador) { gravador.onstop = null; if (gravador.state !== 'inactive') gravador.stop(); gravador.stream.getTracks().forEach(t => t.stop()); gravador = null; }
    if (gravacao) URL.revokeObjectURL(gravacao.previa);
    gravacao = null;
    $('wz-grav').hidden = true; $('wz-ouvir').hidden = true; $('wz-ouvir').removeAttribute('src');
    $('wz-mandar').hidden = true; $('wz-parar').hidden = false;
  }
  async function gravarAudio() {
    if (gravador || gravacao || pedindoMic) return;
    const formato = window.MediaRecorder && FORMATOS.find(f => MediaRecorder.isTypeSupported(f));
    if (!formato || !navigator.mediaDevices) return alert('Este navegador não grava áudio em um formato que o WhatsApp aceita. Atualize o navegador.');
    const id = atual, lista = atualLista;
    let fluxo;
    pedindoMic = true;
    try { fluxo = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { return alert('Não consegui usar o microfone. Libere o acesso nas permissões do navegador.'); }
    finally { pedindoMic = false; }
    if (id !== atual || lista !== atualLista) return fluxo.getTracks().forEach(t => t.stop()); // trocou de conversa
    const partes = [], inicio = Date.now();
    gravador = new MediaRecorder(fluxo, { mimeType: formato });
    gravador.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
    gravador.onstop = () => {
      clearInterval(relogio);
      fluxo.getTracks().forEach(t => t.stop());
      gravador = null;
      const arquivo = new Blob(partes, { type: formato.split(';')[0] });
      if (!arquivo.size) return descartarAudio();
      gravacao = { arquivo, previa: URL.createObjectURL(arquivo) };
      $('wz-ouvir').src = gravacao.previa; $('wz-ouvir').hidden = false;
      $('wz-parar').hidden = true; $('wz-mandar').hidden = false;
      $('wz-tempo').textContent = 'Ouça antes de enviar';
    };
    gravador.start();
    $('wz-grav').hidden = false;
    const mostrar = () => {
      const s = Math.floor((Date.now() - inicio) / 1000);
      $('wz-tempo').textContent = `● Gravando ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      if (s >= 300 && gravador && gravador.state === 'recording') gravador.stop(); // limite de 5 min
    };
    mostrar(); relogio = setInterval(mostrar, 500);
  }
  async function enviarAudio() {
    if (!gravacao || enviando) return;
    const id = atual, lista = atualLista, { arquivo } = gravacao;
    enviando = true; $('wz-enviar').disabled = $('wz-mandar').disabled = true;
    try {
      if (arquivo.size > 16 * 1024 * 1024) throw new Error('Áudio acima de 16 MB');
      const filtro = lista ? { tipo: 'grupo', grupo: lista } : { tipo: 'pessoas', ids: [id] };
      if (lista) {
        const d = (await api('previa', { filtro })).destinatarios;
        if (!d.some(x => x.tem_telefone && !x.optout && x.janela)) throw new Error('Ninguém desta lista escreveu nas últimas 24h.');
      }
      const ext = arquivo.type === 'audio/ogg' ? '.ogg' : '.m4a';
      const caminho = crypto.randomUUID() + ext;
      const { error } = await supabase.storage.from('whatsapp').upload(caminho, arquivo, { contentType: arquivo.type });
      if (error) throw new Error('Falha ao enviar o áudio: ' + error.message);
      const url = supabase.storage.from('whatsapp').getPublicUrl(caminho).data.publicUrl;
      const nome = lista || (conversas.find(x => x.membro_id === id) || {}).nome;
      await api('criar', {
        tipo: 'personalizada', titulo: (lista ? 'Transmissão — ' : 'Conversa — ') + nome, modo: 'texto', mensagem: '🎤 Áudio', filtro,
        anexos: [{ tipo: 'audio', nome: 'audio' + ext, url }], contexto: lista ? { so_audio: true } : { so_audio: true, chat: true }
      });
      descartarAudio();
      desenhado = '';
      if (lista) await carregarTransmissao(); else await carregarConversa();
      carregarLista();
    } catch (e) { alert(e.message); }
    enviando = false; $('wz-enviar').disabled = $('wz-mandar').disabled = false;
  }
  $('wz-mic').onclick = gravarAudio;
  $('wz-parar').onclick = () => { if (gravador && gravador.state === 'recording') gravador.stop(); };
  $('wz-apagar-audio').onclick = descartarAudio;
  $('wz-mandar').onclick = enviarAudio;
  $('wz-volta').addEventListener('click', descartarAudio);

  // emojis, responder marcando e reagir
  $('wz-clipe').insertAdjacentHTML('beforebegin', '<button type="button" id="wz-emo" title="Emojis">😊</button>');
  $('wz-linha').insertAdjacentHTML('beforebegin', '<div id="wz-citando" hidden><span></span><button type="button">✕</button></div><div id="wz-painel" hidden>' +
    '😀 😂 😊 😍 😘 🥰 😉 😅 😢 😭 🙏 👏 🙌 👍 👎 👌 💪 🔥 ✨ 🎉 ❤️ 💙 💚 🎵 🎶 🎤 🎸 🎹 🥁 🕊️ ✝️ ⛪ 📅 ⏰ ✅ ❌'
    .split(' ').map(e => `<button type="button">${e}</button>`).join('') + '</div>');
  document.head.insertAdjacentHTML('beforeend', `<style>
    #wz .wz-b{position:relative} #wz .wz-b.com{margin-bottom:14px}
    #wz .wz-acoes{position:absolute;top:0;right:100%;display:none;white-space:nowrap;padding:0 4px}
    #wz .wz-b:not(.minha) .wz-acoes{right:auto;left:100%} #wz .wz-b:hover .wz-acoes{display:block}
    #wz .wz-acoes button,#wz-painel button{font-size:18px;padding:4px 6px!important}
    #wz .wz-cita{border-left:4px solid #00a884;background:rgba(0,0,0,.05);border-radius:6px;padding:4px 8px;margin-bottom:4px;font-size:12.5px;color:#54656f}
    #wz .wz-reac{position:absolute;left:8px;bottom:-14px;background:#fff;border-radius:12px;padding:0 6px;font-size:13px;box-shadow:0 1px 3px rgba(0,0,0,.2)}
    #wz-citando{display:flex;justify-content:space-between;border-left:4px solid #00a884;background:#fff;border-radius:8px;padding:4px 10px;margin-bottom:6px;font-size:13px}
    #wz-painel{max-height:130px;overflow:auto;margin-bottom:6px}
    #wz-menu-reac{position:fixed;z-index:20;background:#fff;border-radius:24px;padding:4px 8px;box-shadow:0 4px 16px rgba(0,0,0,.25);display:flex;gap:2px}
    #wz-menu-reac button{border:0;background:none;font-size:22px;cursor:pointer;padding:4px}
  </style>`);
  function citar(id) {
    citada = id;
    const m = msgs.find(x => x.id === id), c = $('wz-citando');
    if (!c) return;
    c.hidden = !m;
    if (m) { c.querySelector('span').textContent = m.texto.slice(0, 90); $('wz-texto').focus(); }
  }
  const fecharMenu = () => { const x = $('wz-menu-reac'); if (x) x.remove(); };
  $('wz-citando').querySelector('button').onclick = () => citar(null);
  $('wz-emo').onclick = () => $('wz-painel').hidden = !$('wz-painel').hidden;
  $('wz-painel').onclick = (e) => { if (e.target.tagName === 'BUTTON') { const t = $('wz-texto'); t.setRangeText(e.target.textContent, t.selectionStart, t.selectionEnd, 'end'); t.focus(); } };
  $('wz-msgs').onscroll = fecharMenu;
  $('wz-msgs').onclick = (e) => {
    fecharMenu();
    const b = e.target.closest('.wz-acoes button');
    if (!b) return;
    const id = b.parentNode.dataset.m, membro = atual;
    if (b.hasAttribute('data-citar')) return citar(id);
    const r = b.getBoundingClientRect(), menu = document.createElement('div');
    menu.id = 'wz-menu-reac';
    menu.innerHTML = ['👍', '❤️', '😂', '😮', '😢', '🙏', '✕'].map(x => `<button type="button">${x}</button>`).join('');
    menu.style.top = Math.max(8, r.top - 50) + 'px';
    menu.style.left = Math.max(8, Math.min(r.left - 100, innerWidth - 300)) + 'px';
    menu.onclick = async (ev) => {
      if (ev.target.tagName !== 'BUTTON') return;
      fecharMenu();
      try { await api('reagir', { membro_id: membro, id, emoji: ev.target.textContent === '✕' ? '' : ev.target.textContent }); await carregarConversa(); }
      catch (err) { alert(err.message); }
    };
    document.body.appendChild(menu);
  };

  /* ───────── EDITOR DE LISTAS (usado em Disparos) ───────── */
  caixa.insertAdjacentHTML('beforeend', `<div id="wz-editor" hidden><div role="dialog" aria-modal="true" aria-labelledby="wz-ed-titulo">
    <h3 id="wz-ed-titulo"></h3>
    <input type="text" id="wz-ed-nome" maxlength="40" placeholder="Nome da lista">
    <div id="wz-ed-corpo"><input type="text" id="wz-ed-busca" placeholder="Buscar contato..."><div id="wz-ed-pessoas"></div></div>
    <div class="wz-ed-acoes"><button type="button" id="wz-ed-cancelar">Cancelar</button><button type="button" id="wz-ed-salvar">Salvar</button></div>
  </div></div>`);
  document.head.insertAdjacentHTML('beforeend', `<style>
    #wz-menu-lista{position:fixed;z-index:100002;min-width:200px;max-width:280px;max-height:60vh;overflow:auto;padding:6px 0;background:#fff;border-radius:10px;box-shadow:0 4px 18px rgba(0,0,0,.25)}
    #wz-menu-lista button{display:block;width:100%!important;margin:0!important;padding:10px 16px!important;border:0!important;border-radius:0!important;background:#fff!important;box-shadow:none!important;color:#111b21!important;font:14px inherit;text-align:left;cursor:pointer}
    #wz-menu-lista button:hover{background:#f0f2f5!important}
    #wz-menu-lista button.perigo{color:#b42318!important}
    #wz-editor{position:fixed;inset:0;z-index:100001;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(15,18,13,.45)}
    #wz-editor>div{display:flex;flex-direction:column;gap:10px;width:100%;max-width:420px;max-height:90vh;box-sizing:border-box;padding:20px;background:#fff;border-radius:16px}
    #wz-editor h3{margin:0!important;text-align:left!important;font-size:18px!important}
    #wz-editor input[type=text]{width:100%!important;max-width:none!important;margin:0!important;box-sizing:border-box;border:1px solid #d1d7db!important;border-radius:10px!important;padding:10px 12px!important;font-size:14px!important;background:#fff}
    #wz-ed-corpo{display:flex;flex-direction:column;min-height:0}
    #wz-ed-pessoas{overflow:auto;max-height:45vh;margin-top:6px}
    #wz-ed-pessoas label{display:flex;gap:10px;align-items:center;margin:0;padding:8px 2px;text-align:left;font-size:14px;cursor:pointer}
    #wz-ed-pessoas input{width:17px!important;height:17px;margin:0!important;flex:0 0 auto;accent-color:#008069}
    #wz-ed-pessoas small{color:#667781;margin-left:auto}
    #wz-editor .wz-ed-acoes{display:flex;gap:8px;justify-content:flex-end}
    #wz-editor .wz-ed-acoes button{width:auto!important;margin:0!important;padding:10px 18px!important;border-radius:21px!important;box-shadow:none!important;cursor:pointer;font-weight:700;background:#f0f2f5!important;color:#111b21!important;border:0!important}
    #wz-editor #wz-ed-salvar{background:#008069!important;color:#fff!important}
  </style>`);

  const fecharMenuLista = () => { const x = $('wz-menu-lista'); if (x) x.remove(); };
  function menuLista(x, y, itens) {
    fecharMenuLista();
    const menu = document.createElement('div');
    menu.id = 'wz-menu-lista';
    itens.forEach(([rotulo, acao, classe]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = rotulo; b.className = classe || '';
      b.onclick = () => { fecharMenuLista(); acao(); };
      menu.appendChild(b);
    });
    document.body.appendChild(menu);
    menu.style.left = Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8)) + 'px';
  }
  const opcoesDaLista = (nome, x, y) => menuLista(x, y, [
    ['Editar contatos', () => editarLista(nome)],
    ['Renomear', () => renomearLista(nome)],
    ['Apagar lista', () => apagarLista(nome), 'perigo']
  ]);

  let editando = null, soNome = false;
  const marcados = new Set();
  function desenharPessoas() {
    const t = norm($('wz-ed-busca').value);
    $('wz-ed-pessoas').innerHTML = membros.filter(m => norm(m.nome).includes(t)).map(m =>
      `<label><input type="checkbox" value="${esc(m.id)}" ${marcados.has(m.id) ? 'checked' : ''}>${esc(m.nome)}${m.telefone ? '' : '<small>sem telefone</small>'}</label>`).join('') || '<p>Ninguém encontrado.</p>';
  }
  function abrirEditor(titulo, nome) {
    $('wz-ed-titulo').textContent = titulo;
    $('wz-ed-nome').value = nome || '';
    $('wz-ed-corpo').hidden = soNome;
    $('wz-editor').hidden = false;
  }
  const contarMarcados = () => { $('wz-ed-qtd').textContent = `${marcados.size} pessoa(s) nesta lista`; };
  async function editarLista(nome, copia) {
    await carregarLista(); // pessoas e marcações atualizadas
    editando = nome; soNome = false; marcados.clear();
    membros.filter(m => nome && m.listas.includes(nome)).forEach(m => marcados.add(m.id));
    if (copia) copia.ids.forEach(id => marcados.add(id));
    $('wz-ed-busca').value = '';
    desenharPessoas();
    abrirEditor(nome ? 'Editar lista' : copia ? 'Editar uma cópia' : 'Nova lista', nome || (copia && copia.nome));
    if (!$('wz-ed-qtd')) $('wz-ed-pessoas').insertAdjacentHTML('beforebegin', '<p id="wz-ed-qtd" style="margin:6px 0;font-weight:700;color:#008069"></p>');
    contarMarcados();
    if (!nome) $('wz-ed-nome').focus();
  }
  function renomearLista(nome) {
    editando = nome; soNome = true;
    abrirEditor('Renomear lista', nome);
    $('wz-ed-nome').select();
  }
  const fecharEditor = () => $('wz-editor').hidden = true;
  async function salvarEditor() {
    const botao = $('wz-ed-salvar');
    if (botao.disabled) return;
    botao.disabled = true;
    try {
      const antigo = editando, estavaAberta = !!antigo && antigo === atualLista;
      const { nome } = await api('lista_salvar', { antigo, nome: $('wz-ed-nome').value, ...(soNome ? {} : { ids: [...marcados] }) });
      fecharEditor();
      await carregarLista();
      if (estavaAberta) abrirTransmissao(nome);
      await window.wzListasMudou();
    } catch (e) { alert(e.message); }
    botao.disabled = false;
  }
  async function apagarLista(nome) {
    if (!await dlgConfirmar(`Apagar a lista "${nome}"?\nOs contatos e as conversas não serão apagados.`)) return;
    // some da tela na hora; o servidor apaga em segundo plano
    listas = listas.filter(g => g !== nome);
    if (atualLista === nome) fecharTransmissao();
    desenharListas(); desenharLista(); window.wzListaSumiu(nome);
    try { await api('lista_apagar', { nome }); }
    catch (e) { alert('Não foi possível apagar: ' + e.message); }
    Promise.all([carregarLista(), window.wzListasMudou()]).catch(() => {});
  }

  window.wzListas = { editar: editarLista, opcoes: opcoesDaLista, apagar: apagarLista };
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#wz-menu-lista')) fecharMenuLista(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { fecharMenuLista(); fecharEditor(); } });
  $('wz-ed-cancelar').onclick = fecharEditor;
  $('wz-ed-salvar').onclick = salvarEditor;
  $('wz-ed-nome').onkeydown = (e) => { if (e.key === 'Enter') salvarEditor(); };
  $('wz-ed-busca').oninput = desenharPessoas;
  $('wz-ed-pessoas').onchange = (e) => { e.target.checked ? marcados.add(e.target.value) : marcados.delete(e.target.value); contarMarcados(); };

  $('wz-lista').insertAdjacentHTML('beforebegin', '<div id="wz-transm"></div>');
  $('wz-nome').insertAdjacentHTML('afterend', '<button type="button" id="wz-opcoes" title="Editar, renomear ou apagar a lista" aria-label="Opções da lista" hidden>⋮</button>');
  $('wz-linha').insertAdjacentHTML('afterend', '<button type="button" id="wz-modelo" hidden>Enviar modelo aprovado (vale fora das 24h)</button>');
  document.head.insertAdjacentHTML('beforeend', `<style>
    #wz-transm{flex:0 0 auto;max-height:40%;overflow-y:auto;border-bottom:6px solid #f0f2f5}
    #wz-transm:empty{display:none}
    #wz #wz-opcoes{margin-left:auto!important;font-size:22px;padding:2px 10px!important}
    #wz #wz-modelo{display:block;margin:6px auto 0!important;padding:4px 10px!important;color:#008069!important;font-weight:700;font-size:13px}
    #wz #wz-modelo[hidden]{display:none}
    #wz .wz-b[data-envio]{cursor:pointer}
  </style>`);
  $('wz-transm').onclick = (e) => { const i = e.target.closest('[data-lista]'); if (i) abrirTransmissao(i.dataset.lista); };
  $('wz-transm').oncontextmenu = (e) => {
    const i = e.target.closest('[data-lista]');
    if (i) { e.preventDefault(); opcoesDaLista(i.dataset.lista, e.clientX, e.clientY); }
  };
  $('wz-opcoes').onclick = (e) => { const r = e.target.getBoundingClientRect(); opcoesDaLista(atualLista, r.right - 200, r.bottom + 4); };
  $('wz-modelo').onclick = async () => {
    const nome = atualLista;
    $('wz-barra').querySelector('[data-ir="camp"]').click();
    await window.wzListasMudou();
    $('cp-lista').value = 'g:' + nome;
  };
  $('wz-msgs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-envio]');
    if (!b || e.target.closest('a')) return;
    window.wzIr('com');
    setTimeout(() => document.querySelector(`#lista [data-id="${b.dataset.envio}"]`)?.click(), 800);
  });
  $('wz-busca').oninput = () => { desenharListas(); desenharLista(); };
  $('wz-lista').onclick = (e) => { const i = e.target.closest('[data-id]'); if (i) abrir(i.dataset.id); };
  $('wz-volta').onclick = () => { $('wz').classList.remove('aberta'); atual = null; atualLista = null; desenharListas(); desenharLista(); };
  $('wz-enviar').onclick = () => enviar();
  $('wz-clipe').onclick = () => $('wz-arquivo').click();
  $('wz-arquivo').onchange = async (e) => {
    const f = e.target.files[0];
    if (f && await dlgConfirmar('Enviar "' + f.name + '" para ' + $('wz-nome').textContent + '?')) enviar(f);
    e.target.value = '';
  };
  $('wz-texto').oninput = (e) => { e.target.style.height = '42px'; e.target.style.height = Math.min(e.target.scrollHeight, 130) + 'px'; };
  caixa.addEventListener('click', () => document.body.classList.remove('wz-menu'));
  // o histórico dos envios fica dentro de Disparos
  caixa.querySelector('h2').insertAdjacentHTML('afterend', '<div id="dp-abas" hidden><button type="button" data-dp="camp">Novo disparo</button><button type="button" data-dp="com">Histórico</button></div>');
  document.head.insertAdjacentHTML('beforeend', `<style>
    #dp-abas{display:flex;justify-content:center;gap:4px;margin:0 0 16px} #dp-abas[hidden]{display:none}
    body.wz-app #dp-abas button{width:auto!important;margin:0!important;padding:8px 18px!important;border:0!important;border-radius:18px!important;box-shadow:none!important;background:#e4e6eb!important;color:#111b21!important;font-weight:700;cursor:pointer}
    body.wz-app #dp-abas button.ativo{background:#008069!important;color:#fff!important}
  </style>`);
  $('dp-abas').onclick = (e) => { const b = e.target.closest('[data-dp]'); if (b) irPara(b.dataset.dp); };
  window.wzIr = irPara;
  $('wz-barra').onclick = (e) => {
    const b = e.target.closest('[data-ir]');
    if (b) irPara(b.dataset.ir);
  };
  function irPara(v) {
    if (v !== 'menu') $('aba-modelos').hidden = v !== 'modelos';
    if (v === 'menu') document.body.classList.toggle('wz-menu');
    else if (v === 'modelos') {
      ['aba-conversas', 'aba-com', 'aba-contatos', 'aba-config', 'aba-camp'].forEach(a => $(a).hidden = true);
      marcar(v); $('md-ver').click();
    } else if (v === 'camp') {
      ['conversas', 'com', 'contatos', 'config'].forEach(a => $('aba-' + a).hidden = true);
      marcar(v); window.wzCampanhas();
    } else { $('aba-camp').hidden = true; document.querySelector(`.aba[data-aba="${v}"]`).click(); marcar(v); }
  }
  $('wz-texto').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(); } };
  document.querySelectorAll('.aba').forEach(b => b.addEventListener('click', () => {
    $('aba-conversas').hidden = b.dataset.aba !== 'conversas';
    if (b.dataset.aba === 'conversas') carregarLista();
  }));
  // atualiza sozinho a cada 15 s enquanto a aba está visível
  // a lista é consultada em qualquer aba, para o contador ficar em dia
  setInterval(() => { if (document.hidden) return; carregarLista(); if (!$('aba-conversas').hidden) { carregarConversa(); carregarTransmissao(); } }, 15000);
  // modelo aprovado para uma pessoa só (janela fechada)
  $('wz-aviso').insertAdjacentHTML('afterend', '<button type="button" id="wz-um" hidden>Enviar modelo</button>');
  document.body.insertAdjacentHTML('beforeend', `<div id="wz-um-fundo" class="wa-modal-fundo"><div class="wa-modal" style="max-width:460px;text-align:left">
    <h3>Enviar modelo</h3><select id="um-modelo" style="width:100%;padding:10px"></select><div id="um-campos"></div><p id="um-previa" style="white-space:pre-wrap;background:#d9fdd3;border-radius:10px;padding:10px"></p>
    <div class="wa-acoes"><button type="button" class="wa-btn sec" id="um-fechar">Cancelar</button><button type="button" class="wa-btn" id="um-enviar">Enviar</button></div></div></div>`);
  document.head.insertAdjacentHTML('beforeend', `<style>
    #wz #wz-um{display:block;margin:8px auto 0!important;padding:10px 20px!important;border-radius:21px;background:#008069!important;color:#fff!important;font-weight:700}
    #wz #wz-um[hidden]{display:none}
  </style>`);
  let meus = [], destino = null;
  const textoDe = (m) => (m?.components.find(c => c.type === 'BODY') || {}).text || '';
  const valores = () => Object.fromEntries([...$('um-campos').querySelectorAll('input[data-k]')].map(i => [i.dataset.k, i.value.trim()]));
  const previaUm = () => {
    const v = valores();
    $('um-previa').textContent = textoDe(meus[$('um-modelo').value]).replace(/\{\{\s*(\w+)\s*\}\}/g, (x, k) => v[k] ? v[k].replace('{{nome}}', $('wz-nome').textContent.split(' ')[0]) : x);
  };
  const camposUm = () => {
    const chaves = [...new Set([...textoDe(meus[$('um-modelo').value]).matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map(m => m[1]))];
    const m = meus[$('um-modelo').value];
    $('um-campos').innerHTML = window.wzCamposModelo(m, textoDe(m), chaves, () => '', 'display:block;width:100%;box-sizing:border-box;padding:10px;font-size:16px');
    previaUm();
  };
  $('um-modelo').onchange = camposUm;
  $('um-campos').oninput = previaUm;
  $('um-fechar').onclick = () => $('wz-um-fundo').classList.remove('aberto');
  $('wz-um').onclick = async () => {
    destino = atual;
    try {
      meus = (await api('modelos')).modelos.filter(m => !/^(hello_world|sample_)/.test(m.name) && !m.components.some(c => c.type === 'HEADER' && c.format !== 'TEXT'));
    } catch (e) { return alert(e.message); }
    if (!meus.length) return alert('Nenhum modelo aprovado ainda. Crie em Modelos, na barra lateral.');
    $('um-modelo').innerHTML = meus.map((m, i) => `<option value="${i}">${esc(m.name)}</option>`).join('');
    camposUm(); $('wz-um-fundo').classList.add('aberto');
  };
  $('um-enviar').onclick = async () => {
    const m = meus[$('um-modelo').value], p = valores(), b = $('um-enviar');
    if (Object.values(p).some(x => !x)) return alert('Preencha todos os campos.');
    b.disabled = true;
    try {
      const est = await api('estado');
      const mes = est.mes_ativo ? new Date(est.mes_ativo.slice(0, 7) + '-15').toLocaleDateString('pt-BR', { month: 'long' }) : '';
      await api('criar', {
        tipo: /^mg_(disponibilidade|pend)/.test(m.name) ? 'disponibilidade' : m.name.startsWith('mg_escala') ? 'escala_repertorio' : 'personalizada',
        titulo: `${m.name} - ${$('wz-nome').textContent}`, modo: 'modelo', filtro: { tipo: 'pessoas', ids: [String(destino)] },
        modelo: { nome: m.name, idioma: m.language, componentes: m.components, parametros: p, sufixo_url: '' },
        contexto: { mes, mes_ref: est.mes_ativo, link_app: est.app_url || location.origin }, anexos: []
      });
      $('wz-um-fundo').classList.remove('aberto'); desenhado = ''; carregarConversa();
    } catch (e) { alert(e.message); }
    b.disabled = false;
  };

  // emojis do próprio aparelho, por categoria
  const faixa = (a, z) => Array.from({ length: z - a + 1 }, (_, i) => String.fromCodePoint(a + i)).filter(c => /\p{Emoji_Presentation}/u.test(c));
  const grupos = [
    ['😀', [...faixa(0x1F600, 0x1F64F), ...faixa(0x1F910, 0x1F92F), ...faixa(0x1F970, 0x1F97A)]],
    ['👍', [...faixa(0x1F440, 0x1F487), ...faixa(0x1F90C, 0x1F90F), ...faixa(0x1F918, 0x1F91F), ...faixa(0x1F930, 0x1F93A), '💪', '🙏', '👏']],
    ['❤️', ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', ...faixa(0x1F493, 0x1F49F), '✨', '⭐', '🔥', '✅', '❌', '❗', '❓', '✝️']],
    ['🎵', [...faixa(0x1F3A4, 0x1F3BC), ...faixa(0x1F380, 0x1F393), '🥁', '🕊️', '⛪', '📅', '⏰', '📢', '📍', '📎', '🔗', '🇧🇷']],
    ['🌿', [...faixa(0x1F300, 0x1F320), ...faixa(0x1F330, 0x1F37F), ...faixa(0x1F400, 0x1F43E)]],
    ['🚗', [...faixa(0x1F680, 0x1F6A4), ...faixa(0x1F3E0, 0x1F3F0), ...faixa(0x1F4A1, 0x1F4FC)]]
  ];
  const botoes = (l) => l.map(e => `<button type="button" data-e>${e}</button>`).join('');
  const painel = $('wz-painel');
  painel.innerHTML = '<div id="wz-cats">' + grupos.map((g, i) => `<button type="button" data-cat="${i}">${g[0]}</button>`).join('') + '</div><div id="wz-emojis">' + botoes(grupos[0][1]) + '</div>';
  painel.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.cat) { $('wz-emojis').innerHTML = botoes(grupos[b.dataset.cat][1]); $('wz-emojis').scrollTop = 0; return; }
    const t = $('wz-texto'); t.setRangeText(b.textContent, t.selectionStart, t.selectionEnd, 'end');
  };
  document.head.insertAdjacentHTML('beforeend', `<style>
    #wz #wz-painel{max-height:none;overflow:visible}
    #wz-cats{display:flex;justify-content:space-around;border-bottom:1px solid #d1d7db}
    #wz-emojis{display:grid;grid-template-columns:repeat(auto-fill,minmax(40px,1fr));max-height:220px;overflow-y:auto}
    #wz #wz-painel button{font-size:25px;padding:5px 0!important}
  </style>`);

  carregarLista();
})();

// ── CAMPANHAS: listas de envio e disparos ──
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
  let E, modelos = [], instr = {};

  document.querySelector('.admin-box').insertAdjacentHTML('beforeend', `<section id="aba-camp" hidden><div class="cp">
    <div class="cp-card"><h3>Novo disparo</h3>
      <p class="cp-passo">Para quem?</p>
      <div class="cp-chips" id="cp-chips"></div>
      <label>Lista<select id="cp-lista"></select></label>
      <p id="cp-contagem" aria-live="polite"></p>
      <p class="cp-passo">Qual mensagem?</p>
      <label>Modelo aprovado ou texto livre<select id="cp-modelo"></select></label>
      <div id="cp-params"></div>
      <label id="cp-texto-l" hidden>Mensagem (só chega com a janela aberta)<textarea id="cp-texto" rows="6" maxlength="4096" placeholder="Músicas de hoje: cole os links aqui"></textarea></label>
      <label id="cp-anexo-l" hidden>Imagem ou PDF do modelo<input type="file" id="cp-anexo" accept="image/jpeg,image/png,application/pdf"></label>
      <p id="cp-previa"></p>
      <p class="cp-passo">Quando?</p>
      <div class="cp-chips"><button type="button" class="cp-chip ativo" data-quando="agora">Agora</button><button type="button" class="cp-chip" data-quando="depois">Agendar</button></div>
      <div id="cp-quando-bloco" hidden><label>Agendar (vazio = enviar agora)<input type="datetime-local" id="cp-quando"></label></div>
      <details class="cp-mais"><summary>Mais opções</summary>
        <label>Nome (opcional)<input id="cp-nome" placeholder="Disponibilidade de janeiro"></label>
        <label>Enviar para<select id="cp-janela">
        <option value="">Todos da lista</option>
        <option value="fechada">Só quem está com a janela fechada</option>
        <option value="aberta">Só quem está com a janela aberta</option>
      </select></label>
      </details>
      <button type="button" class="wa-btn" id="cp-enviar">Enviar agora</button>
      <button type="button" class="wa-btn sec" id="cp-escala">Escala + repertório</button>
    </div>
    <div class="cp-card"><h3>Minhas listas</h3><div id="cp-listas"></div>
      <button type="button" class="wa-btn sec" data-nova>+ Nova lista</button>
    </div>
  </div></section>`);
  document.head.insertAdjacentHTML('beforeend', `<style>
    .cp{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start} .cp-larga{grid-column:1/-1}
    .cp-card{background:#fff;border-radius:14px;padding:18px;min-width:0;box-shadow:0 1px 3px rgba(0,0,0,.08)}
    .cp-card h3{margin:0 0 12px!important;text-align:left!important;font-size:17px!important}
    .cp label{display:block;font-size:12px;font-weight:700;color:#54656f;margin-bottom:12px;text-align:left}
    .cp input:not([type=checkbox]),.cp select{display:block;width:100%!important;max-width:none!important;box-sizing:border-box;margin:4px 0 0!important;border:1px solid #d1d7db!important;border-radius:10px!important;padding:10px!important;font-size:14px!important;background:#fff}
    .cp .wa-btn{width:auto!important;margin:8px 8px 0 0!important;padding:10px 16px!important;border-radius:10px;cursor:pointer}
    .cp-linha{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:9px 0;border-bottom:1px solid #f0f2f5;font-size:13.5px;cursor:pointer;text-align:left}
    .cp-linha button[data-opcoes]{width:auto!important;margin:0 0 0 8px!important;padding:2px 10px!important;border:0!important;background:transparent!important;box-shadow:none!important;color:#54656f!important;font-size:20px;cursor:pointer}
    #cp-previa{white-space:pre-wrap;background:#d9fdd3;border-radius:10px;padding:10px;font-size:13.5px;text-align:left}
    #cp-previa:empty{display:none}
    .cp textarea{display:block;width:100%!important;max-width:none!important;box-sizing:border-box;margin:4px 0 0!important;border:1px solid #d1d7db!important;border-radius:10px!important;padding:10px!important;font:14px/1.45 inherit;background:#fff;resize:vertical}
    #cp-contagem{margin:-6px 0 12px;font-size:12.5px;color:#54656f;text-align:left} #cp-contagem:empty{display:none}
    .cp-passo{margin:14px 0 8px;font-weight:800;font-size:14px;text-align:left}
    .cp-chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}
    .cp .cp-chip{width:auto!important;margin:0!important;padding:9px 16px!important;border:1px solid #d1d7db!important;border-radius:20px!important;background:#fff!important;color:#111b21!important;box-shadow:none!important;cursor:pointer}
    .cp .cp-chip.ativo{background:#d8fdd2!important;border-color:#008069!important;color:#006653!important;font-weight:700}
    .cp-mais{margin:6px 0 8px;text-align:left;font-size:13px;color:#54656f} .cp-mais summary{cursor:pointer;margin-bottom:10px}
    @media(max-width:900px){.cp{grid-template-columns:1fr}}
  </style>`);

  const grupos = () => [...new Set(E.contatos.flatMap(c => c.grupos || []))].sort();
  const naLista = (g) => E.contatos.filter(c => c.membro_id !== '_listas' && (c.grupos || []).includes(g)).map(c => c.membro_id);
  const unicos = (l) => [...new Set(l.filter(Boolean))].sort();

  function desenhar() {
    const antes = $('cp-lista').value;
    const op = (v, n) => `<option value="${esc(v)}">${esc(n)}</option>`;
    $('cp-lista').innerHTML = op('', 'Escolha a lista...') +
      '<optgroup label="Minhas listas">' + grupos().map(g => op('g:' + g, g)).join('') + '</optgroup><optgroup label="Automáticas">' +
      op('t:', 'Todos os membros') + op('p:', 'Quem não respondeu a disponibilidade') +
      unicos(E.membros.map(m => m.ministerio)).map(m => op('m:' + m, 'Ministério: ' + m)).join('') +
      op('v:', 'Vocal') + op('n:', 'Instrumental') + '</optgroup>';
    $('cp-lista').value = antes;
    chips();
    $('cp-listas').innerHTML = grupos().map(g => `<div class="cp-linha" data-g="${esc(g)}"><b>${esc(g)}</b><span>${naLista(g).length} pessoa(s)<button type="button" data-opcoes title="Editar, renomear ou apagar" aria-label="Opções da lista ${esc(g)}">⋮</button></span></div>`).join('') || '<p>Nenhuma lista ainda.</p>';
  }

  function chips() {
    $('cp-chips').innerHTML = grupos().map(g => `<button type="button" class="cp-chip ${$('cp-lista').value === 'g:' + g ? 'ativo' : ''}" data-lista-chip="${esc(g)}">${esc(g)} (${naLista(g).length})</button>`).join('');
  }
  $('cp-chips').onclick = (e) => {
    const b = e.target.closest('[data-lista-chip]');
    if (b) { $('cp-lista').value = 'g:' + b.dataset.listaChip; chips(); contar(); }
  };
  document.querySelector('#aba-camp').addEventListener('click', (e) => {
    const b = e.target.closest('[data-quando]');
    if (!b) return;
    const depois = b.dataset.quando === 'depois';
    document.querySelectorAll('[data-quando]').forEach(x => x.classList.toggle('ativo', x === b));
    $('cp-quando-bloco').hidden = !depois;
    if (!depois) $('cp-quando').value = '';
    $('cp-enviar').textContent = depois ? 'Agendar' : 'Enviar agora';
  });

  window.wzPessoasDa = async (v) => {
    if (!E) return null;
    const ativos = E.membros.map(x => String(x.id));
    const [t, x] = v.split(/:(.*)/s);
    if (t === 'g') return naLista(x).map(String).filter(id => ativos.includes(id));
    if (t === 't') return ativos;
    if (t === 'm') return E.membros.filter(m => m.ministerio === x).map(m => String(m.id));
    if (t === 'v' || t === 'n') return E.membros.filter(m => (t === 'v' ? ['canta', 'toca_canta'] : ['toca', 'toca_canta']).includes(instr[m.id])).map(m => String(m.id));
    const d = await window.wzApi('previa', { filtro: { tipo: 'pendentes', mes_ref: E.mes_ativo } });
    return d.destinatarios.map(p => String(p.membro_id));
  };

  window.wzListaSumiu = (nome) => {
    if (!E) return;
    E.contatos.forEach(c => c.grupos = (c.grupos || []).filter(g => g !== nome));
    desenhar();
  };
  window.wzListasMudou = async () => { E = await window.wzApi('estado'); desenhar(); };

  const modelo = () => modelos[$('cp-modelo').value];
  const corpo = () => ((modelo() || {}).components || []).find(c => c.type === 'BODY')?.text || '';
  const midia = () => ((modelo() || {}).components || []).some(c => c.type === 'HEADER' && c.format !== 'TEXT');
  const params = () => Object.fromEntries([...$('cp-params').querySelectorAll('input[data-k]')].map(i => [i.dataset.k, i.value]));
  function previa() {
    const p = params();
    $('cp-previa').textContent = corpo().replace(/\{\{\s*(\w+)\s*\}\}/g, (x, k) => p[k] ? p[k].replace('{{nome}}', 'Maria') : x);
  }
  const livre = () => $('cp-modelo').value === 'texto';
  const OPCAO_TEXTO = '<option value="texto">Texto livre (janela aberta)</option>';

  function filtroDaLista() {
    const [t, v] = $('cp-lista').value.split(/:(.*)/s);
    if (!t) return null;
    return t === 'g' ? { tipo: 'grupo', grupo: v } : t === 'm' ? { tipo: 'ministerio', ministerio: v }
      : t === 'p' ? { tipo: 'pendentes', mes_ref: E.mes_ativo }
      : { tipo: 'pessoas', ids: E.membros.filter(x => t === 't' || (t === 'v' ? ['canta', 'toca_canta'] : ['toca', 'toca_canta']).includes(instr[x.id])).map(x => String(x.id)) };
  }
  let pedido = 0;
  async function contar() {
    const filtro = filtroDaLista(), meu = ++pedido;
    $('cp-contagem').textContent = filtro ? 'Conferindo as janelas...' : '';
    if (!filtro) return;
    try {
      const d = (await window.wzApi('previa', { filtro })).destinatarios;
      if (meu !== pedido) return; // a lista mudou enquanto consultava
      const com = d.filter(x => x.tem_telefone && !x.optout), abertas = com.filter(x => x.janela).length;
      $('cp-contagem').textContent = `Agora: ${abertas} com janela aberta · ${com.length - abertas} fechada` +
        (d.length > com.length ? ` · ${d.length - com.length} sem telefone ou pediram para parar` : '');
    } catch (e) { if (meu === pedido) $('cp-contagem').textContent = e.message; }
  }

  function campos() {
    $('cp-texto-l').hidden = !livre();
    if (livre()) $('cp-janela').value = 'aberta';
    $('cp-janela').disabled = livre();
    const disp = /^mg_(disponibilidade|pend)/.test(modelo()?.name || '');
    const chaves = [...new Set([...corpo().matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map(m => m[1]))];
    $('cp-params').innerHTML = window.wzCamposModelo(modelo(), corpo(), chaves, k => disp && k === '2' ? 'Data limite' : '', '');
    $('cp-anexo-l').hidden = !midia(); previa();
  }

  async function disparar() {
    const escolhida = $('cp-lista').selectedOptions[0]?.text || 'Disparo';
    const nome = $('cp-nome').value.trim() || `${escolhida} - ${new Date().toLocaleDateString('pt-BR')}`, base = filtroDaLista(), m = modelo(), quando = $('cp-quando').value;
    const texto = $('cp-texto').value.trim(), janela = $('cp-janela').value;
    if (!base || !(m || livre())) return alert('Escolha a lista e a mensagem.');
    if (!$('cp-quando-bloco').hidden && !quando) return alert('Escolha a data e a hora do envio.');
    if (livre() && !texto) return alert('Escreva a mensagem.');
    if (Object.values(params()).some(x => !x.trim())) return alert('Preencha todos os campos do modelo.');
    if (midia() && !$('cp-anexo').files[0]) return alert('Este modelo precisa de imagem ou PDF.');
    const filtro = janela ? { ...base, janela } : base;
    const b = $('cp-enviar'); b.disabled = true;
    try {
      // agendado: a janela será conferida na hora, então conta a lista inteira
      const d = (await window.wzApi('previa', { filtro: quando ? base : filtro })).destinatarios;
      const com = d.filter(x => x.tem_telefone && !x.optout).length;
      if (!com) throw new Error(janela && !quando ? `Ninguém dessa lista está com a janela ${janela} agora.` : 'Ninguém dessa lista tem telefone para receber.');
      const resumo = quando && janela ? `Na hora do envio, vai somente para quem estiver com a janela ${janela}.` : `Vai para ${com} pessoa(s).`;
      if (await dlgConfirmar(`${quando ? 'Agendar' : 'Enviar'} "${nome}"?\n${resumo}`)) {
        const mes = E.mes_ativo ? MESES[+E.mes_ativo.slice(5) - 1] : '';
        const r = await window.wzApi('criar', livre() ? {
          tipo: 'personalizada', titulo: nome, modo: 'texto', mensagem: texto, filtro, contexto: {}, anexos: [],
          agendar_para: quando ? quando + ':00-03:00' : null
        } : {
          tipo: /^mg_(disponibilidade|pend)/.test(m.name) ? 'disponibilidade' : m.name.startsWith('mg_escala') ? 'escala_repertorio' : 'personalizada',
          titulo: nome, modo: 'modelo', filtro,
          modelo: { nome: m.name, idioma: m.language, componentes: m.components, parametros: params(), sufixo_url: '' },
          contexto: { mes, mes_ref: E.mes_ativo, link_app: E.app_url || location.origin },
          anexos: midia() ? [await window.wzSubir($('cp-anexo').files[0])] : [],
          agendar_para: quando ? quando + ':00-03:00' : null
        });
        alert(quando ? 'Disparo agendado.' : r.restam ? `Enviando. Faltam ${r.restam}, o agendador conclui.` : 'Disparo processado. Confira o resultado em Histórico.');
        $('cp-nome').value = ''; $('cp-texto').value = ''; E = await window.wzApi('estado'); desenhar();
      }
    } catch (e) { alert(e.message); }
    b.disabled = false;
  }

  window.wzCampanhas = async function () {
    $('aba-camp').hidden = false;
    try {
      E = await window.wzApi('estado'); desenhar();
      if (!$('cp-modelo').options.length) $('cp-modelo').innerHTML = '<option value="">Escolha...</option>' + OPCAO_TEXTO;
      contar();
      const [mods, mb] = await Promise.all([window.wzApi('modelos'), supabase.from('membros').select('id, tipo')]);
      modelos = mods.modelos.filter(m => !/^(hello_world|sample_)/.test(m.name));
      instr = Object.fromEntries((mb.data || []).map(x => [x.id, x.tipo]));
      const antes = $('cp-modelo').value;
      $('cp-modelo').innerHTML = `<option value="">${modelos.length ? 'Escolha...' : 'Nenhum modelo aprovado ainda'}</option>` + OPCAO_TEXTO + modelos.map((m, i) => `<option value="${i}">${esc(m.name)}</option>`).join('');
      $('cp-modelo').value = antes; desenhar();
    } catch (e) { alert(e.message); }
  };
  $('cp-modelo').onchange = campos;
  $('cp-lista').onchange = () => { chips(); contar(); };
  $('cp-params').oninput = previa;
  $('cp-enviar').onclick = disparar;
  $('cp-listas').oncontextmenu = (e) => {
    const g = e.target.closest('[data-g]');
    if (g) { e.preventDefault(); window.wzListas.opcoes(g.dataset.g, e.clientX, e.clientY); }
  };
  $('cp-escala').onclick = () => { $('btn-nova').click(); $('f-tipo').value = 'escala_repertorio'; $('f-tipo').dispatchEvent(new Event('change')); };
  $('aba-camp').addEventListener('click', (e) => {
    const g = e.target.closest('[data-g]'), c = e.target.closest('[data-c]');
    if (g && e.target.closest('[data-opcoes]')) { const r = e.target.getBoundingClientRect(); window.wzListas.opcoes(g.dataset.g, r.right - 200, r.bottom + 4); }
    else if (g) window.wzListas.editar(g.dataset.g);
    else if (e.target.closest('[data-nova]')) window.wzListas.editar(null);
    else if (c) { window.wzIr('com'); setTimeout(() => document.querySelector(`#lista [data-id="${c.dataset.c}"]`)?.click(), 800); }
  });
})();
// Modelos da Meta: lista e editor com prévia (enviados para aprovação da Meta)
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SITUACAO = { APPROVED: ['Aprovado', 'ok'], PENDING: ['Em análise', 'espera'], REJECTED: ['Recusado', 'ruim'], PAUSED: ['Pausado', 'espera'], DISABLED: ['Desativado', 'ruim'], IN_APPEAL: ['Em recurso', 'espera'] };
  const CATEGORIA = { UTILITY: 'Utilidade', MARKETING: 'Marketing', AUTHENTICATION: 'Autenticação' };
  const situacao = (s) => SITUACAO[s] || [s, 'espera'];
  const pilula = (s) => `<span class="md-pilula ${situacao(s)[1]}">${esc(situacao(s)[0])}</span>`;
  let modelos = [];

  document.querySelector('#aba-camp .cp').insertAdjacentHTML('beforeend', `<div class="cp-card md">
    <div id="md-v-lista">
      <div class="md-barra">
        <input type="search" id="md-busca" placeholder="Pesquisar modelos">
        <select id="md-filtro"><option value="">Todos os status</option><option value="APPROVED">Aprovado</option><option value="PENDING">Em análise</option><option value="REJECTED">Recusado</option></select>
        <button type="button" class="wa-btn sec" id="md-ver">Atualizar</button>
        <button type="button" class="wa-btn" id="md-novo">Criar modelo</button>
      </div>
      <div class="md-colunas"><div class="md-caixa">
        <div class="md-linha md-titulos"><span>Nome do modelo</span><span>Categoria</span><span>Idioma</span><span>Status</span></div>
        <div id="md-lista"></div>
      </div><aside class="md-lado" id="md-detalhe" hidden></aside></div>
    </div>

    <div id="md-v-novo" hidden>
      <button type="button" class="md-voltar" id="md-voltar">‹ Todos os modelos</button>
      <div class="md-colunas">
        <div>
          <div class="md-caixa md-bloco"><h4>Nome e idioma</h4>
            <label>Nome do modelo<span class="md-prefixo"><b>mg_</b><input id="md-nome" placeholder="chegada" maxlength="60"></span></label>
            <div class="md-duas"><label>Categoria<select id="md-cat"><option value="UTILITY">Utilidade</option><option value="MARKETING">Marketing</option></select></label>
            <label>Idioma<input value="Português (BR)" disabled></label></div>
          </div>
          <div class="md-caixa md-bloco"><h4>Conteúdo</h4>
            <label>Cabeçalho <em>opcional</em><input id="md-cabecalho" maxlength="60" placeholder="Escala do fim de semana"></label>
            <label>Corpo<textarea id="md-texto" rows="6" maxlength="1024" placeholder="Oi, {{1}}! Tá chegando? Sua escala no {{2}} é às {{3}}. Me avisa por aqui quando chegar."></textarea></label>
            <div class="md-ferramentas"><button type="button" data-marca="*"><b>N</b></button><button type="button" data-marca="_"><i>I</i></button><button type="button" data-marca="~"><s>T</s></button><button type="button" id="md-variavel">+ Adicionar variável</button><small id="md-conta">0/1024</small></div>
            <div id="md-exemplos"></div>
            <label>Rodapé <em>opcional</em><input id="md-rodape" maxlength="60" placeholder="Música Geral Fortaleza"></label>
          </div>
          <div class="md-caixa md-bloco"><h4>Botões <em>opcional</em></h4>
            <div id="md-botoes"></div>
            <div class="md-ferramentas"><button type="button" data-botao="QUICK_REPLY">+ Resposta rápida</button><button type="button" data-botao="URL">+ Acessar site</button></div>
          </div>
          <div class="md-acoes"><button type="button" class="wa-btn sec" id="md-cancelar">Cancelar</button><button type="button" class="wa-btn" id="md-criar">Enviar para análise</button></div>
        </div>
        <aside class="md-lado"><h4>Prévia do modelo</h4><div id="md-previa"></div></aside>
      </div>
    </div></div>`);

  // balão como o do WhatsApp
  const marcacao = (t) => esc(t).replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/_([^_\n]+)_/g, '<i>$1</i>').replace(/~([^~\n]+)~/g, '<s>$1</s>');
  function balao({ cabecalho, midia, corpo, rodape, botoes }) {
    return `<div class="md-fundo"><div class="md-balao">
      ${midia ? `<div class="md-midia">${midia === 'IMAGE' ? '🖼️ Imagem' : midia === 'VIDEO' ? '🎬 Vídeo' : '📄 Documento'}</div>` : ''}
      ${cabecalho ? `<strong>${esc(cabecalho)}</strong>` : ''}<p>${marcacao(corpo || 'A mensagem aparece aqui.')}</p>
      ${rodape ? `<small>${esc(rodape)}</small>` : ''}</div>
      ${(botoes || []).map(b => `<div class="md-botao">${b.tipo === 'URL' ? '↗' : '↩'} ${esc(b.texto || 'Botão')}</div>`).join('')}</div>`;
  }

  /* lista */
  function desenharTabela() {
    const t = $('md-busca').value.trim().toLowerCase(), f = $('md-filtro').value;
    const l = modelos.filter(m => m.name.includes(t) && (!f || m.status === f));
    $('md-lista').innerHTML = l.map(m => `<button type="button" class="md-linha" data-m="${esc(m.name)}"><span><b>${esc(m.name)}</b></span><span>${esc(CATEGORIA[m.category] || m.category || '')}</span><span>${m.language === 'pt_BR' ? 'Português (BR)' : esc(m.language || '')}</span><span>${pilula(m.status)}</span></button>`).join('')
      || `<p class="md-vazio">${modelos.length ? 'Nenhum modelo com esse filtro.' : 'Nenhum modelo ainda.'}</p>`;
  }
  function detalhar(nome) {
    const m = modelos.find(x => x.name === nome);
    if (!m) return;
    const c = (tipo) => (m.components || []).find(x => x.type === tipo) || {};
    const h = c('HEADER');
    $('md-detalhe').hidden = false;
    $('md-detalhe').innerHTML = `<h4>${esc(m.name)}</h4>${pilula(m.status)}${m.status === 'REJECTED' && m.rejected_reason && m.rejected_reason !== 'NONE' ? `<p class="md-motivo">Motivo: ${esc(m.rejected_reason)}</p>` : ''}
      ${balao({ cabecalho: h.text, midia: h.format && h.format !== 'TEXT' ? h.format : '', corpo: c('BODY').text, rodape: c('FOOTER').text, botoes: (c('BUTTONS').buttons || []).map(b => ({ tipo: b.type, texto: b.text })) })}`;
  }
  async function listar() {
    $('md-lista').innerHTML = '<p class="md-vazio">Carregando...</p>';
    try { modelos = (await window.wzApi('modelos_todos')).modelos; desenharTabela(); }
    catch (e) { $('md-lista').innerHTML = `<p class="md-vazio">${esc(e.message)}</p>`; }
  }

  /* editor */
  const numeros = () => [...new Set([...$('md-texto').value.matchAll(/\{\{(\d+)\}\}/g)].map(m => +m[1]))].sort((a, b) => a - b);
  const exemplos = () => [...$('md-exemplos').querySelectorAll('input')].map(i => i.value.trim());
  const botoes = () => [...$('md-botoes').children].map(d => ({ tipo: d.dataset.tipo, texto: d.querySelector('.md-b-texto').value.trim(), url: d.querySelector('.md-b-url')?.value.trim() }));
  function previa() {
    const ex = exemplos(), ns = numeros();
    $('md-previa').innerHTML = balao({ cabecalho: $('md-cabecalho').value, corpo: $('md-texto').value.replace(/\{\{(\d+)\}\}/g, (x, n) => ex[ns.indexOf(+n)] || x), rodape: $('md-rodape').value, botoes: botoes() });
    $('md-conta').textContent = `${$('md-texto').value.length}/1024`;
  }
  function campos() {
    const antes = Object.fromEntries([...$('md-exemplos').querySelectorAll('input')].map(i => [i.dataset.n, i.value]));
    $('md-exemplos').innerHTML = (numeros().length ? '<p class="md-dica">Exemplos das variáveis (a Meta usa na análise)</p>' : '') +
      numeros().map(n => `<label class="md-exemplo"><b>{{${n}}}</b><input data-n="${n}" value="${esc(antes[n] || '')}" placeholder="${n === 1 ? 'Maria' : 'Exemplo'}"></label>`).join('');
    previa();
  }
  function inserir(antes, depois) {
    const t = $('md-texto'), a = t.selectionStart, b = t.selectionEnd;
    t.setRangeText(antes + t.value.slice(a, b) + depois, a, b, 'end'); t.focus(); campos();
  }
  function novoBotao(tipo) {
    const b = botoes();
    if (tipo === 'URL' && b.some(x => x.tipo === 'URL')) return alert('Use só um botão de site.');
    if (b.length >= 4) return alert('Use no máximo 4 botões.');
    $('md-botoes').insertAdjacentHTML('beforeend', `<div class="md-item" data-tipo="${tipo}"><input class="md-b-texto" maxlength="25" placeholder="${tipo === 'URL' ? 'Abrir o app' : 'Cheguei'}">${tipo === 'URL' ? '<input class="md-b-url" type="url" placeholder="https://musica-geral.vercel.app">' : ''}<button type="button" data-tirar aria-label="Remover botão">✕</button></div>`);
    previa();
  }
  const ver = (novo) => { $('md-v-lista').hidden = novo; $('md-v-novo').hidden = !novo; if (novo) previa(); };
  function limpar() {
    ['md-nome', 'md-cabecalho', 'md-texto', 'md-rodape'].forEach(id => $(id).value = '');
    $('md-cat').value = 'UTILITY'; $('md-exemplos').innerHTML = $('md-botoes').innerHTML = '';
  }

  $('md-ver').onclick = listar;
  $('md-busca').oninput = $('md-filtro').onchange = desenharTabela;
  $('md-lista').onclick = (e) => { const l = e.target.closest('[data-m]'); if (l) detalhar(l.dataset.m); };
  $('md-novo').onclick = () => ver(true);
  $('md-voltar').onclick = () => ver(false);
  $('md-cancelar').onclick = () => { limpar(); ver(false); };
  const editor = $('md-v-novo');
  editor.addEventListener('input', (e) => e.target.id === 'md-texto' ? campos() : previa());
  editor.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.marca) inserir(b.dataset.marca, b.dataset.marca);
    else if (b.id === 'md-variavel') { const t = $('md-texto'); t.selectionStart = t.selectionEnd; inserir(`{{${Math.max(0, ...numeros()) + 1}}}`, ''); }
    else if (b.dataset.botao) novoBotao(b.dataset.botao);
    else if (b.hasAttribute('data-tirar')) { b.parentNode.remove(); previa(); }
  });

  $('md-criar').onclick = async () => {
    const curto = $('md-nome').value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/^mg_/, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const texto = $('md-texto').value.trim(), ns = numeros(), ex = exemplos(), bts = botoes();
    const cabecalho = $('md-cabecalho').value.trim(), rodape = $('md-rodape').value.trim();
    if (!curto || !texto) return alert('Preencha o nome e o corpo da mensagem.');
    if (ns.some((n, i) => n !== i + 1)) return alert('Numere os campos em ordem: {{1}}, {{2}}, {{3}}...');
    if (/^\{\{\d+\}\}|\{\{\d+\}\}\W*$/.test(texto)) return alert('A Meta não aceita campo no começo nem no fim da mensagem.');
    if (/\{\{/.test(cabecalho + rodape)) return alert('Use variáveis só no corpo da mensagem.');
    if (ex.some(x => !x)) return alert('Preencha um exemplo para cada campo.');
    if (bts.some(b => !b.texto || (b.tipo === 'URL' && !/^https:\/\/\S+$/.test(b.url)))) return alert('Preencha o texto de cada botão. O endereço do site começa com https://');
    // a Meta pede as respostas rápidas juntas, antes do botão de site
    bts.sort((a, b) => (a.tipo === 'URL') - (b.tipo === 'URL'));
    const b = $('md-criar'); b.disabled = true;
    try {
      await window.wzApi('criar_modelo', { nome: 'mg_' + curto, categoria: $('md-cat').value, texto, exemplos: ex, cabecalho, rodape, botoes: bts });
      alert('Modelo mg_' + curto + ' enviado para análise.');
      limpar(); ver(false); listar();
    } catch (e) { alert(e.message); }
    b.disabled = false;
  };

  document.head.insertAdjacentHTML('beforeend', `<style>
    #aba-modelos{max-width:1100px;margin:0 auto;text-align:left}
    #aba-modelos .md{background:none!important;border:0!important;box-shadow:none!important;padding:0!important;margin:0!important;max-width:none}
    #aba-modelos [hidden]{display:none!important}
    #aba-modelos input,#aba-modelos select,#aba-modelos textarea{box-sizing:border-box;width:100%;margin:0!important;padding:9px 12px!important;border:1px solid #ccd0d5!important;border-radius:6px!important;background:#fff;font:14px/20px inherit;color:#1c2b33}
    #aba-modelos input:disabled{background:#f0f2f5;color:#667781}
    #aba-modelos button{width:auto;margin:0;box-shadow:none;cursor:pointer}
    #aba-modelos h4{margin:0 0 12px;font-size:15px;color:#1c2b33}
    #aba-modelos em{font-style:normal;font-weight:400;color:#8a8d91}
    #aba-modelos label{display:block;margin:0 0 14px;font-size:13px;font-weight:600;color:#1c2b33;text-align:left}
    #aba-modelos label>input,#aba-modelos label>select,#aba-modelos label>textarea{display:block;margin-top:6px!important}
    .md-barra{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px} #aba-modelos .md-barra input{flex:1;min-width:180px;width:auto} #aba-modelos .md-barra select{width:auto}
    .md-colunas{display:flex;gap:16px;align-items:flex-start} .md-colunas>div{flex:1;min-width:0}
    .md-caixa{background:#fff;border:1px solid #dadde1;border-radius:8px} .md-bloco{padding:16px;margin-bottom:12px}
    #aba-modelos .md-linha{display:grid;grid-template-columns:minmax(0,2.2fr) 1fr 1.1fr 100px;gap:10px;align-items:center;width:100%;padding:13px 16px;border:0;border-bottom:1px solid #eceef0;border-radius:0;background:#fff;color:#1c2b33;font:13.5px inherit;text-align:left}
    #aba-modelos .md-linha span{overflow-wrap:anywhere}
    #aba-modelos button.md-linha:hover{background:#f5f6f7}
    #aba-modelos .md-titulos{font-weight:700;font-size:12px;color:#606770;background:#f5f6f7;border-radius:8px 8px 0 0}
    .md-vazio{margin:0;padding:24px;text-align:center;color:#667781}
    .md-pilula{display:inline-block;padding:3px 10px;border-radius:12px;font-size:12px;font-weight:700;white-space:nowrap}
    .md-pilula.ok{background:#d9f2e3;color:#0b6b3a} .md-pilula.espera{background:#fff1cc;color:#7a5200} .md-pilula.ruim{background:#fde0e0;color:#a31d1d}
    .md-motivo{font-size:13px;color:#a31d1d}
    .md-lado{flex:0 0 320px;position:sticky;top:0;background:#fff;border:1px solid #dadde1;border-radius:8px;padding:16px;box-sizing:border-box}
    .md-fundo{margin-top:12px;padding:16px 12px;border-radius:8px;background:#efeae2}
    .md-balao{background:#fff;border-radius:0 8px 8px 8px;padding:8px 10px;font-size:14px;line-height:1.4;color:#111b21;overflow-wrap:anywhere;box-shadow:0 1px 1px rgba(0,0,0,.12)}
    .md-balao p{margin:0;white-space:pre-wrap} .md-balao strong{display:block;margin-bottom:4px} .md-balao small{display:block;margin-top:6px;color:#8696a0}
    .md-midia{background:#e9edef;border-radius:6px;padding:28px;text-align:center;color:#54656f;margin-bottom:8px}
    .md-botao{margin-top:4px;background:#fff;border-radius:8px;padding:9px;text-align:center;color:#027eb5;font-size:14px;box-shadow:0 1px 1px rgba(0,0,0,.12)}
    .md-prefixo{display:flex;align-items:center;gap:6px;margin-top:6px} .md-prefixo b{color:#667781}
    .md-duas{display:grid;grid-template-columns:1fr 1fr;gap:12px}
    .md-ferramentas{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:-6px 0 14px}
    #aba-modelos .md-ferramentas button,#aba-modelos .md-item button{border:1px solid #ccd0d5;border-radius:6px;background:#fff;color:#1c2b33;padding:6px 11px;font-size:13px}
    .md-ferramentas small{margin-left:auto;color:#8a8d91}
    .md-dica{margin:0 0 8px;font-size:12px;color:#606770}
    #aba-modelos .md-exemplo{display:flex;align-items:center;gap:10px;margin-bottom:8px} #aba-modelos .md-exemplo input{margin:0!important}
    .md-item{display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap} #aba-modelos .md-item input{flex:1;min-width:140px;width:auto}
    #aba-modelos .md-voltar{border:0;background:none;color:#008069;font-weight:700;padding:0 0 12px}
    .md-acoes{display:flex;justify-content:flex-end;gap:8px}
    @media(max-width:900px){
      .md-colunas{flex-direction:column;align-items:stretch} .md-lado{flex:none;position:static}
      #aba-modelos .md-titulos{display:none}
      #aba-modelos .md-linha{grid-template-columns:1fr auto} #aba-modelos .md-linha span:nth-child(2),#aba-modelos .md-linha span:nth-child(3){display:none}
      .md-duas{grid-template-columns:1fr}
      #aba-modelos input,#aba-modelos select,#aba-modelos textarea{font-size:16px!important}
    }
  </style>`);
})();

// Campanhas em passos: nome → lista → mensagem
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tela = document.querySelector('#aba-camp .cp');
  const form = $('cp-nome').closest('.cp-card');
  const listasCard = $('cp-listas').closest('.cp-card');
  const modelosCard = $('md-criar').closest('.cp-card');
  listasCard.hidden = true;
  // os modelos têm tela própria, aberta pela barra lateral
  const abaModelos = document.createElement('section');
  abaModelos.id = 'aba-modelos'; abaModelos.hidden = true;
  abaModelos.innerHTML = '<div></div>';
  abaModelos.firstChild.append(modelosCard);
  $('aba-camp').after(abaModelos);
  tela.classList.add('cp-um');

  const passo = (n) => { const d = document.createElement('div'); d.className = 'cp-tela'; d.dataset.p = n; return d; };
  const p1 = passo(1), p2 = passo(2), p3 = passo(3);
  p1.innerHTML = '<h3>Novo disparo</h3>';
  p2.innerHTML = '<div class="cp-topo"><button type="button" data-ir-passo="1" aria-label="Voltar">‹</button><b>Escolha a lista</b></div><button type="button" class="cp-row" data-criar><span class="cp-bola">+</span>Criar lista</button><div id="cp-rows"></div>';
  p3.innerHTML = '<div class="cp-topo"><button type="button" data-ir-passo="2" aria-label="Voltar">‹</button><div><b id="cp-t-nome"></b><small id="cp-t-lista"></small></div></div>';

  const nome = $('cp-nome').closest('label');
  nome.firstChild.textContent = 'Nome do disparo';
  p1.append(nome);
  p1.insertAdjacentHTML('beforeend', '<p class="cp-dica">Escreva um nome, escolha uma lista e depois a mensagem.</p>');
  p1.insertAdjacentHTML('beforeend', '<button type="button" class="wa-btn" data-ir-passo="2">Avançar</button><p class="cp-links"><button type="button" data-modelos>Modelos</button></p>');
  $('cp-escala').hidden = true;
  [$('cp-contagem'), $('cp-modelo').closest('label'), $('cp-params'), $('cp-texto').closest('label'), $('cp-anexo').closest('label'), $('cp-previa'),
    form.querySelector('[data-quando]').parentNode, $('cp-quando-bloco'), form.querySelector('.cp-mais'), $('cp-enviar')].forEach(el => p3.append(el));
  $('cp-lista').closest('label').hidden = $('cp-chips').hidden = true;
  form.querySelectorAll(':scope > h3, :scope > .cp-passo').forEach(el => el.hidden = true);
  form.append(p1, p2, p3);

  const mobile = matchMedia('(max-width:900px)');
  let atualP = 1;
  form.insertAdjacentHTML('afterbegin', '<div id="cp-prog"><div id="cp-barra"><span></span></div><ol><li>1. Nome</li><li>2. Lista</li><li>3. Mensagem e envio</li></ol></div>');
  form.classList.add('cp-passos');
  const ICO = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const PESSOAS = ICO('M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19M10 11a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4M20 19v-1.5a3.5 3.5 0 0 0-2.6-3.4M15.5 4.8a3.2 3.2 0 0 1 0 6.1');
  const LAPIS = ICO('M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4');
  const LIXO = ICO('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5');
  const CERTO = ICO('M5 12.5l4.5 4.5L19 7.5');
  function linhas() {
    const opcoes = [...$('cp-lista').options].filter(o => o.value);
    const acao = (atributos, rotulo, icone, classe) => `<button type="button" class="cp-acao ${classe || ''}" ${atributos} title="${rotulo}" aria-label="${rotulo}">${icone}</button>`;
    const bloco = (titulo, itens) => itens.length ? `<h4 class="cp-grupo">${titulo}</h4><div class="cp-caixa">` + itens.map(o => {
      const g = o.value.startsWith('g:') ? o.value.slice(2) : null;
      return `<div class="cp-lin ${o.selected ? 'ativo' : ''}"><button type="button" class="cp-row" data-v="${esc(o.value)}"><span class="cp-bola">${o.selected ? CERTO : PESSOAS}</span><span class="cp-nomes"><b>${esc(o.text)}</b><small data-qtd="${esc(o.value)}">contando...</small></span></button><div class="cp-acoes">` +
        (g === null ? acao(`data-copiar="${esc(o.value)}" data-nome="${esc(o.text)}"`, 'Editar', LAPIS)
          : acao(`data-editar="${esc(g)}"`, 'Editar', LAPIS) + acao(`data-excluir="${esc(g)}"`, 'Excluir', LIXO, 'excluir')) + '</div></div>';
    }).join('') + '</div>' : '';
    $('cp-rows').innerHTML = bloco('Minhas listas', opcoes.filter(o => o.value.startsWith('g:'))) +
      bloco('Listas automáticas', opcoes.filter(o => !o.value.startsWith('g:')));
    $('cp-rows').querySelectorAll('[data-qtd]').forEach(async el => {
      try {
        const ids = await window.wzPessoasDa(el.dataset.qtd);
        el.textContent = ids ? `${ids.length} ${ids.length === 1 ? 'pessoa' : 'pessoas'}` : '';
      } catch (e) { el.textContent = ''; }
    });
  }
  // no computador os três passos ficam lado a lado; no celular, um por vez
  function atualizar() {
    const temNome = !!$('cp-nome').value.trim(), temLista = temNome && !!$('cp-lista').value;
    [p1, p2, p3].forEach((p, i) => {
      p.hidden = mobile.matches && i + 1 !== atualP;
      p.classList.toggle('travado', !mobile.matches && i === 2 && !temLista);
      p.inert = p.classList.contains('travado');
    });
    const feitos = temLista ? 2 : temNome ? 1 : 0;
    $('cp-barra').firstChild.style.width = ((feitos + (feitos === 2 ? 0.5 : 0.15)) / 3 * 100) + '%';
    $('cp-prog').querySelectorAll('li').forEach((li, i) => li.className = i < feitos ? 'feito' : i === feitos ? 'agora' : '');
    $('cp-t-nome').textContent = $('cp-nome').value || 'Mensagem';
    $('cp-t-lista').textContent = $('cp-lista').value ? $('cp-lista').selectedOptions[0].text : '';
  }
  function ir(n) { atualP = n; if (n === 2) linhas(); atualizar(); }
  $('cp-nome').addEventListener('input', atualizar);
  mobile.addEventListener('change', atualizar);
  form.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.irPasso) {
      if (+b.dataset.irPasso > 1 && !$('cp-nome').value.trim()) return alert('Dê um nome ao disparo.');
      ir(+b.dataset.irPasso);
    } else if (b.hasAttribute('data-criar')) window.wzListas.editar(null);
    else if (b.hasAttribute('data-editar')) window.wzListas.editar(b.dataset.editar);
    else if (b.hasAttribute('data-copiar')) window.wzPessoasDa(b.dataset.copiar).then(ids =>
      window.wzListas.editar(null, { nome: (b.dataset.nome.replace(/^Ministério: /, '') + ' (minha)').slice(0, 40), ids: ids || [] })).catch(e => alert(e.message));
    else if (b.hasAttribute('data-excluir')) window.wzListas.apagar(b.dataset.excluir);
    else if (b.dataset.v) { $('cp-lista').value = b.dataset.v; $('cp-lista').dispatchEvent(new Event('change')); linhas(); ir(3); }
    else if (b.hasAttribute('data-modelos')) $('wz-barra').querySelector('[data-ir="modelos"]').click();
  });
  // a lista foi redesenhada: atualiza as linhas; depois de enviar, volta ao começo
  new MutationObserver(() => setTimeout(() => { linhas(); if (!$('cp-nome').value) atualP = 1; atualizar(); })).observe($('cp-lista'), { childList: true });

  document.head.insertAdjacentHTML('beforeend', `<style>
    .cp.cp-um{grid-template-columns:minmax(0,560px);justify-content:center}
    .cp-tela[hidden]{display:none}
    #cp-barra{height:8px;border-radius:4px;background:#e4e6eb;overflow:hidden} #cp-barra span{display:block;height:100%;background:#008069;transition:width .3s}
    #cp-prog ol{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;list-style:none;margin:8px 0 14px;padding:0;font-weight:700;font-size:13px;color:#8696a0;text-align:left}
    #cp-prog li.feito,#cp-prog li.agora{color:#008069} #cp-prog li.feito::after{content:" ✓"}
    #cp-rows{max-height:55vh;overflow-y:auto}
    .cp-dica{margin:10px 0;color:#667781;font-size:14px;text-align:left}
    .cp-grupo{margin:18px 0 6px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#8696a0;text-align:left}
    .cp-caixa{border:1px solid #e9edef;border-radius:14px;overflow:hidden;background:#fff}
    .cp-lin{display:flex;align-items:center;padding-right:8px}
    .cp-lin+.cp-lin{border-top:1px solid #f0f2f5}
    .cp-lin:hover{background:#f7f9fa} .cp-lin.ativo{background:#e7f6f1}
    .cp .cp-lin .cp-row{flex:1;min-width:0;width:auto!important;border:0!important;padding:10px 12px!important;gap:12px;background:none!important}
    .cp-nomes{min-width:0} .cp-row b{display:block;font-size:15px;line-height:1.3} .cp-row small{display:block;font-size:13px;color:#667781;font-weight:500}
    .cp-lin .cp-bola{flex:0 0 40px;height:40px} .cp-lin.ativo .cp-bola{background:#008069;color:#fff}
    .cp-bola svg,.cp-acao svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
    .cp-acoes{display:flex;gap:2px;flex-shrink:0}
    .cp .cp-acoes .cp-acao{display:flex;align-items:center;justify-content:center;width:40px!important;height:40px;min-height:0;margin:0!important;padding:0!important;border:0!important;border-radius:50%!important;background:none!important;box-shadow:none!important;color:#8696a0!important;cursor:pointer}
    .cp .cp-acoes .cp-acao:hover{background:#eef1f3!important;color:#008069!important}
    .cp .cp-acoes .cp-acao.excluir:hover{background:#fdeeee!important;color:#b42318!important}
    @media(min-width:901px){
      .cp.cp-um{grid-template-columns:minmax(0,1fr)}
      .cp .cp-card.cp-passos{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;align-items:start;background:none;box-shadow:none;padding:0}
      #cp-prog{grid-column:1/-1}
      .cp-passos .cp-tela{background:#fff;border-radius:14px;padding:18px;min-height:62vh;box-shadow:0 1px 3px rgba(0,0,0,.08);transition:opacity .2s}
      .cp-tela.travado{opacity:.45}
      .cp-passos [data-ir-passo]{display:none!important}
    }
    .cp-topo{display:flex;align-items:center;gap:10px;margin-bottom:12px;text-align:left} .cp-topo small{display:block;color:#667781}
    .cp .cp-topo button{width:auto!important;margin:0!important;padding:0 8px!important;border:0!important;background:none!important;box-shadow:none!important;color:#111b21!important;font-size:30px;line-height:1;cursor:pointer}
    .cp .cp-row{display:flex;align-items:center;gap:14px;width:100%!important;margin:0!important;padding:10px 4px!important;border:0!important;border-bottom:1px solid #f0f2f5!important;border-radius:0!important;background:none!important;box-shadow:none!important;color:#111b21!important;font-size:16px;text-align:left;cursor:pointer}
    .cp .cp-row.ativo{background:#f0f2f5!important}
    .cp-bola{flex:0 0 46px;height:46px;border-radius:50%;background:#d1f4ec;color:#008069;display:flex;align-items:center;justify-content:center;font-size:22px}
    .cp-links{display:flex;justify-content:center;gap:18px;margin:16px 0 0}
    .cp .cp-links button{margin:0!important;padding:4px!important;border:0!important;background:none!important;box-shadow:none!important;color:#008069!important;font-weight:700;cursor:pointer;width:auto!important}
  </style>`);
  ir(1);
})();

// Celular: interface de app de mensagens (abas embaixo e conversa em tela cheia)
document.head.insertAdjacentHTML('beforeend', `<style>
@media(max-width:800px){
  #wz-barra{left:0;right:0;top:auto;bottom:0;width:auto;height:calc(62px + env(safe-area-inset-bottom));padding:6px 4px env(safe-area-inset-bottom);flex-direction:row;justify-content:space-around;align-items:flex-start;gap:0;background:#fff;border-top:1px solid #e9edef}
  #wz-barra i{display:none}
  #wz-barra button{flex:1;width:auto;height:52px;flex-direction:column;gap:3px;color:#54656f;font:600 11px/1 -apple-system,BlinkMacSystemFont,sans-serif}
  #wz-barra button:hover,#wz-barra button.ativo{background:transparent;color:#008069}
  #wz-barra button.ativo svg{background:#d8fdd2;border-radius:14px;padding:2px 14px;width:52px;height:26px}
  #wz-barra [data-ir="conversas"]::after{content:"Conversas"}
  #wz-barra [data-ir="contatos"]::after{content:"Contatos"}
  #wz-barra [data-ir="camp"]::after{content:"Disparos"}
  #wz-barra [data-ir="modelos"]::after{content:"Modelos"}
  #wz-barra [data-ir="menu"]::after{content:"Menu"}
  html body.wz-app.wz-app .admin-box{left:0!important;top:env(safe-area-inset-top);bottom:calc(62px + env(safe-area-inset-bottom));background:#fff!important}
  html body.wz-app.wz-menu .admin-box{left:220px!important;right:-220px}
  html body.wz-app.wz-menu #wz-barra{left:220px;right:-220px}
  #wz,#wz .wz-esq{border:0}
  #wz .wz-topo{padding:12px 16px 8px;font-size:24px}
  #wz .wz-item{padding:10px 16px;gap:14px;border:0}
  #wz .wz-foto{width:50px;height:50px}
  #wz .wz-resumo b{font-size:16.5px;font-weight:600}
  #wz .wz-resumo small{font-size:14px}

  /* conversa aberta: tela cheia */
  body:has(.conversando #wz.aberta) #wz-barra{display:none}
  body.wz-app:has(.conversando #wz.aberta) .admin-box.admin-box{bottom:0}
  #wz .wz-cab{padding:6px 10px;gap:8px;background:#fff;min-height:56px}
  #wz .wz-cab .wz-foto{width:38px;height:38px}
  #wz .wz-volta{font-size:30px!important;line-height:1;color:#111b21;padding:0 6px!important}
  #wz .wz-msgs{padding:10px 12px}
  #wz .wz-b{max-width:85%;font-size:15.5px;border-radius:12px;border-top-left-radius:2px}
  #wz .wz-b.minha{border-radius:12px;border-top-right-radius:2px}
  #wz .wz-rodape{padding:6px 8px calc(6px + env(safe-area-inset-bottom));background:#efeae2}
  #wz .wz-linha{gap:4px}
  #wz #wz-emo,#wz #wz-clipe{padding:0!important;width:34px!important;height:42px}
  #wz #wz-enviar{width:42px!important;min-width:42px;padding:0!important;height:42px!important;border-radius:50%!important;font-size:0!important;flex:0 0 auto}
  #wz #wz-enviar::after{content:"➤";font-size:18px}
}
</style>`);