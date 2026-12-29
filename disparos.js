// Tela de Disparos: listas à esquerda, mensagem no meio e prévia como no celular.
(function () {
  const $ = (id) => document.getElementById(id);
  if (!$('dp-abas') || !window.wzCartao) return;
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
  const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  let E, modelos = [], instr = {}, carregouModelos = false;

  const ICO = (d) => `<svg class="dp-i" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const I = {
    pessoas: 'M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19M10 11a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4M20 19v-1.5a3.5 3.5 0 0 0-2.6-3.4M15.5 4.8a3.2 3.2 0 0 1 0 6.1',
    lapis: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
    lixo: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
    mais: 'M12 5v14M5 12h14',
    lupa: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM21 21l-4.3-4.3',
    enviar: 'M22 2 11 13M22 2l-7 20-4-9-9-4z',
    relogio: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2',
    clipe: 'M21 11.5 12.5 20a5 5 0 0 1-7-7L14 4.500a3.300 3.300 0 0 1 4.700 4.700L10.200 17.700a1.700 1.700 0 0 1-2.400-2.400L15 8',
    voltar: 'M15 5l-7 7 7 7'
  };

  /* ───────── cabeçalho com as abas ───────── */
  const abas = $('dp-abas');
  abas.innerHTML = '<div class="dp-titulo"><h1>Disparos</h1><p>Envie avisos, escalas e lembretes pelo WhatsApp</p></div>' +
    '<div class="dp-seg"><button type="button" data-dp="camp">Novo disparo</button><button type="button" data-dp="com">Histórico</button></div>';

  /* ───────── estrutura ───────── */
  document.querySelector('.admin-box').insertAdjacentHTML('beforeend', `<section id="aba-camp" hidden><div class="dp" data-passo="1">
    <select id="cp-lista" hidden></select>

    <aside class="dp-card dp-listas">
      <header><h2><i>1</i>Para quem?</h2></header>
      <div class="dp-busca">${ICO(I.lupa)}<input type="search" id="dp-busca" placeholder="Buscar lista"></div>
      <button type="button" class="dp-nova" data-criar>${ICO(I.mais)}Criar lista</button>
      <div id="cp-rows"></div>
    </aside>

    <div class="dp-card dp-msg">
      <header><button type="button" class="dp-volta" data-voltar-lista aria-label="Voltar">${ICO(I.voltar)}</button><h2><i>2</i>Qual mensagem?</h2></header>
      <div class="dp-publico" id="dp-publico"></div>
      <p id="cp-contagem" aria-live="polite"></p>

      <select id="cp-modelo" hidden></select>
      <div class="dp-busca dp-busca-modelo">${ICO(I.lupa)}<input type="search" id="dp-busca-modelo" placeholder="Pesquisar modelo por nome ou texto" aria-label="Pesquisar modelo"></div>
      <div class="dp-modelos" id="dp-modelos"></div>
      <div id="cp-params"></div>
      <label id="cp-texto-l" hidden>Mensagem<textarea id="cp-texto" rows="6" maxlength="4096" placeholder="Músicas de hoje: cole os links aqui"></textarea><small>Só chega a quem está com a janela de 24h aberta.</small></label>
      <label id="cp-anexo-l" class="dp-anexo" hidden>${ICO(I.clipe)}<span id="dp-anexo-nome">Escolher imagem ou PDF do modelo</span><input type="file" id="cp-anexo" accept="image/jpeg,image/png,application/pdf"></label>

      <h3>Quando enviar?</h3>
      <div class="dp-opcoes"><button type="button" class="ativo" data-quando="agora">${ICO(I.enviar)}Agora</button><button type="button" data-quando="depois">${ICO(I.relogio)}Agendar</button></div>
      <div id="cp-quando-bloco" hidden><label>Data e hora do envio<input type="datetime-local" id="cp-quando"></label></div>

      <h3>Quem da lista recebe?</h3>
      <select id="cp-janela" hidden><option value="">Todos</option><option value="fechada">Fechada</option><option value="aberta">Aberta</option></select>
      <div class="dp-opcoes" id="dp-janela"><button type="button" data-j="">Todos</button><button type="button" data-j="aberta">Só janela aberta</button><button type="button" data-j="fechada">Só janela fechada</button></div>
    </div>

    <aside class="dp-lado">
      <div class="dp-fone">
        <div class="dp-fone-topo"><span>MG</span><div><b>Música Geral Fortaleza</b><small>Prévia da mensagem</small></div></div>
        <div class="dp-fone-tela" id="cp-previa"></div>
      </div>
      <button type="button" class="dp-enviar" id="cp-enviar">${ICO(I.enviar)}<span>Enviar agora</span></button>
      <p class="dp-falta" id="dp-falta"></p>
    </aside>
  </div></section>`);

  const tela = () => document.querySelector('#aba-camp .dp');
  const grupos = () => [...new Set(E.contatos.flatMap(c => c.grupos || []))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const naLista = (g) => E.contatos.filter(c => c.membro_id !== '_listas' && (c.grupos || []).includes(g)).map(c => c.membro_id);
  const unicos = (l) => [...new Set(l.filter(Boolean))].sort();
  const livre = () => $('cp-modelo').value === 'texto';
  const modelo = () => modelos[$('cp-modelo').value];
  const corpo = () => ((modelo() || {}).components || []).find(c => c.type === 'BODY')?.text || '';
  const midia = () => ((modelo() || {}).components || []).some(c => c.type === 'HEADER' && c.format !== 'TEXT');
  const params = () => Object.fromEntries([...$('cp-params').querySelectorAll('input[data-k]')].map(i => [i.dataset.k, i.value]));
  // "mg_novo_compromisso" vira "Novo compromisso"
  const bonito = (n) => { const s = n.replace(/^mg_/, '').replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };

  /* ───────── listas ───────── */
  const cores = ['#d9fdd3|#1f7a46', '#e7defc|#5b3fb8', '#ffe2cf|#a8481a', '#d5ecff|#1466a8', '#ffdbe7|#ad2d5c', '#fff0bf|#8a6200'];
  const cor = (s) => { const [f, l] = cores[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % cores.length].split('|'); return `background:${f};color:${l}`; };
  const contagens = new Map();

  function desenhar() {
    if (!E) return;
    const antes = $('cp-lista').value;
    const automaticas = [['t:', 'Todos os membros'], ['p:', 'Quem não respondeu a disponibilidade'],
      ...unicos(E.membros.map(m => m.ministerio)).map(m => ['m:' + m, 'Ministério: ' + m]), ['v:', 'Vocal'], ['n:', 'Instrumental']];
    const minhas = grupos().map(g => ['g:' + g, g]);
    $('cp-lista').innerHTML = [['', 'Escolha a lista...'], ...minhas, ...automaticas].map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join('');
    $('cp-lista').value = antes;
    if ($('cp-lista').selectedIndex < 0) $('cp-lista').value = '';

    const t = semAcento($('dp-busca').value);
    const acao = (atributos, rotulo, d, classe = '') => `<button type="button" class="dp-acao ${classe}" ${atributos} title="${rotulo}" aria-label="${rotulo}">${ICO(d)}</button>`;
    const bloco = (titulo, itens) => {
      const vis = itens.filter(([, n]) => semAcento(n).includes(t));
      return vis.length ? `<h4>${titulo}</h4>` + vis.map(([v, n]) => {
        const g = v.startsWith('g:') ? v.slice(2) : null;
        return `<div class="dp-lin" data-lin="${esc(v)}"><button type="button" class="dp-item" data-v="${esc(v)}"><span class="dp-bola" style="${cor(n)}">${ICO(I.pessoas)}</span><span><b>${esc(n)}</b><small data-qtd="${esc(v)}">${contagens.get(v) || 'contando...'}</small></span></button><div class="dp-acoes">` +
          (g === null ? acao(`data-copiar="${esc(v)}" data-nome="${esc(n)}"`, 'Copiar para editar', I.lapis)
            : acao(`data-editar="${esc(g)}"`, 'Editar', I.lapis) + acao(`data-excluir="${esc(g)}"`, 'Excluir', I.lixo, 'excluir')) + '</div></div>';
      }).join('') : '';
    };
    $('cp-rows').innerHTML = bloco('Minhas listas', minhas) + bloco('Listas automáticas', automaticas) || '<p class="dp-vazio">Nenhuma lista com esse nome.</p>';
    atualizar();
  }

  async function contarLinhas() {
    await Promise.all([...$('cp-lista').options].filter(o => o.value).map(async o => {
      try {
        const ids = await window.wzPessoasDa(o.value);
        if (!ids) return;
        const texto = `${ids.length} ${ids.length === 1 ? 'pessoa' : 'pessoas'}`;
        contagens.set(o.value, texto);
        document.querySelectorAll('#cp-rows [data-qtd]').forEach(el => { if (el.dataset.qtd === o.value) el.textContent = texto; });
      } catch (e) {}
    }));
  }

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
    desenhar(); contar();
  };
  window.wzListasMudou = async () => { E = await window.wzApi('estado'); desenhar(); contarLinhas(); contar(); };

  function filtroDaLista() {
    const [t, v] = $('cp-lista').value.split(/:(.*)/s);
    if (!t) return null;
    return t === 'g' ? { tipo: 'grupo', grupo: v } : t === 'm' ? { tipo: 'ministerio', ministerio: v }
      : t === 'p' ? { tipo: 'pendentes', mes_ref: E.mes_ativo }
      : { tipo: 'pessoas', ids: E.membros.filter(x => t === 't' || (t === 'v' ? ['canta', 'toca_canta'] : ['toca', 'toca_canta']).includes(instr[x.id])).map(x => String(x.id)) };
  }

  /* ───────── quantas pessoas ───────── */
  let pedido = 0;
  async function contar() {
    const filtro = E && filtroDaLista(), meu = ++pedido;
    const numeros = (a, b, c) => $('dp-publico').innerHTML = [['Vão receber', a, ''], ['Janela aberta', b, 'verde'], ['Janela fechada', c, 'ambar']]
      .map(([r, n, k]) => `<div class="${k}"><b>${n}</b><span>${r}</span></div>`).join('');
    numeros('–', '–', '–');
    $('cp-contagem').textContent = filtro ? 'Conferindo as janelas...' : '';
    if (!filtro) return;
    try {
      const d = (await window.wzApi('previa', { filtro })).destinatarios;
      if (meu !== pedido) return; // a lista mudou enquanto consultava
      const com = d.filter(x => x.tem_telefone && !x.optout), abertas = com.filter(x => x.janela).length;
      numeros(com.length, abertas, com.length - abertas);
      $('cp-contagem').textContent = d.length > com.length ? `${d.length - com.length} sem telefone ou pediram para parar.` : '';
    } catch (e) { if (meu === pedido) $('cp-contagem').textContent = e.message; }
  }

  /* ───────── mensagem ───────── */
  function cartoes() {
    const item = (v, nome, tipo) => `<button type="button" class="dp-modelo ${$('cp-modelo').value === v ? 'ativo' : ''}" data-m="${v}"><b>${esc(nome)}</b><small>${esc(tipo)}</small></button>`;
    // procura no nome e em todo o texto do modelo (cabeçalho, corpo, rodapé), sem ligar para acento
    const t = semAcento($('dp-busca-modelo').value).trim();
    const achou = (...textos) => semAcento(textos.join(' ')).includes(t);
    const achados = modelos.map((m, i) => [m, i]).filter(([m]) => achou(m.name, bonito(m.name), ...m.components.map(c => c.text || '')));
    const html = (achou('Texto livre') ? item('texto', 'Texto livre', 'Serviço · só janela aberta') : '') +
      achados.map(([m, i]) => item(String(i), m.name, { UTILITY: 'Utilidade', MARKETING: 'Marketing', AUTHENTICATION: 'Autenticação' }[m.category] || m.category || '')).join('');
    $('dp-modelos').innerHTML = html + (!carregouModelos ? '<p class="dp-vazio">Carregando modelos...</p>'
      : !html ? '<p class="dp-vazio">Nenhum modelo encontrado.</p>' : !modelos.length ? '<p class="dp-vazio">Nenhum modelo aprovado ainda.</p>' : '');
  }

  function previa() {
    const p = params();
    const trocar = (t) => t.replace(/\{\{\s*(\w+)\s*\}\}/g, (x, k) => p[k] ? p[k].replace('{{nome}}', 'Maria') : x);
    const hora = '<span class="wz-meta">' + new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Fortaleza', hour: '2-digit', minute: '2-digit' }) + '</span>';
    let html = '';
    if (livre()) {
      const t = $('cp-texto').value;
      html = t.trim() ? window.wzCartao({ corpo: t }, hora) : '';
    } else if (modelo()) html = window.wzCartao(window.wzPartes(modelo().components, trocar), hora);
    $('cp-previa').innerHTML = html ? `<div class="dp-balao">${html}</div>` : '<p>Escolha uma mensagem para ver como ela chega.</p>';
  }

  function campos() {
    $('cp-texto-l').hidden = !livre();
    if (livre()) $('cp-janela').value = 'aberta';
    const disp = /^mg_(disponibilidade|pend)/.test(modelo()?.name || '');
    const chaves = [...new Set([...corpo().matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map(m => m[1]))];
    $('cp-params').innerHTML = window.wzCamposModelo(modelo(), corpo(), chaves, k => disp && k === '2' ? 'Data limite' : '', '');
    $('cp-anexo-l').hidden = !midia();
    cartoes(); previa(); atualizar();
  }

  /* ───────── estado da tela ───────── */
  function atualizar() {
    const v = $('cp-lista').value, temMsg = livre() || !!modelo(), depois = !$('cp-quando-bloco').hidden;
    if (!v) tela().dataset.passo = '1';
    document.querySelectorAll('#cp-rows .dp-lin').forEach(l => l.classList.toggle('ativo', l.dataset.lin === v));
    document.querySelectorAll('#dp-janela button').forEach(b => {
      b.classList.toggle('ativo', b.dataset.j === $('cp-janela').value);
      b.disabled = livre() && b.dataset.j !== 'aberta';
    });
    $('cp-enviar').querySelector('span').textContent = depois ? 'Agendar disparo' : 'Enviar agora';
    $('cp-enviar').disabled = !v || !temMsg;
    $('dp-falta').textContent = !v ? 'Escolha uma lista.' : !temMsg ? 'Escolha uma mensagem.' : `Para: ${$('cp-lista').selectedOptions[0].text}`;
  }

  async function disparar() {
    const escolhida = $('cp-lista').selectedOptions[0]?.text || 'Disparo';
    const nome = `${escolhida} - ${new Date().toLocaleDateString('pt-BR')}`, base = filtroDaLista(), m = modelo(), quando = $('cp-quando').value;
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
        $('cp-lista').value = ''; $('cp-texto').value = ''; E = await window.wzApi('estado'); desenhar(); contar(); previa();
      }
    } catch (e) { alert(e.message); }
    b.disabled = false; atualizar();
  }

  window.wzCampanhas = async function () {
    $('aba-camp').hidden = false;
    if (!$('cp-modelo').options.length) { $('cp-modelo').innerHTML = '<option value=""></option><option value="texto">Texto livre</option>'; cartoes(); previa(); contar(); }
    try {
      E = await window.wzApi('estado'); desenhar(); contar();
      const [mods, mb] = await Promise.all([window.wzApi('modelos'), supabase.from('membros').select('id, tipo')]);
      modelos = mods.modelos.filter(m => !/^(hello_world|sample_)/.test(m.name));
      instr = Object.fromEntries((mb.data || []).map(x => [x.id, x.tipo]));
      carregouModelos = true;
      const antes = $('cp-modelo').value;
      $('cp-modelo').innerHTML = '<option value=""></option><option value="texto">Texto livre</option>' + modelos.map((m, i) => `<option value="${i}">${esc(m.name)}</option>`).join('');
      $('cp-modelo').value = antes; cartoes(); desenhar(); contarLinhas();
    } catch (e) { alert(e.message); }
  };

  /* ───────── eventos ───────── */
  $('cp-lista').onchange = () => { if ($('cp-lista').value) tela().dataset.passo = '2'; atualizar(); contar(); };
  $('cp-modelo').onchange = campos;
  $('cp-params').oninput = $('cp-params').onchange = previa;
  $('cp-texto').oninput = previa;
  $('cp-anexo').onchange = () => $('dp-anexo-nome').textContent = $('cp-anexo').files[0]?.name || 'Escolher imagem ou PDF do modelo';
  $('cp-enviar').onclick = disparar;
  $('dp-busca').oninput = desenhar;
  $('dp-busca-modelo').oninput = cartoes;
  $('cp-rows').oncontextmenu = (e) => {
    const g = e.target.closest('[data-lin^="g:"]');
    if (g) { e.preventDefault(); window.wzListas.opcoes(g.dataset.lin.slice(2), e.clientX, e.clientY); }
  };
  $('aba-camp').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (b.hasAttribute('data-criar')) window.wzListas.editar(null);
    else if (d.editar !== undefined) window.wzListas.editar(d.editar);
    else if (d.excluir !== undefined) window.wzListas.apagar(d.excluir);
    else if (d.copiar !== undefined) window.wzPessoasDa(d.copiar).then(ids =>
      window.wzListas.editar(null, { nome: (d.nome.replace(/^Ministério: /, '') + ' (minha)').slice(0, 40), ids: ids || [] })).catch(err => alert(err.message));
    else if (d.v !== undefined) { $('cp-lista').value = d.v; $('cp-lista').dispatchEvent(new Event('change')); }
    else if (b.hasAttribute('data-voltar-lista')) tela().dataset.passo = '1';
    else if (d.m !== undefined) { $('cp-modelo').value = d.m; campos(); }
    else if (d.j !== undefined) { $('cp-janela').value = d.j; atualizar(); }
    else if (d.quando) {
      const depois = d.quando === 'depois';
      document.querySelectorAll('[data-quando]').forEach(x => x.classList.toggle('ativo', x === b));
      $('cp-quando-bloco').hidden = !depois;
      if (!depois) $('cp-quando').value = '';
      atualizar();
    }
  });

  /* ───────── estilo ───────── */
  const F = 'html body.wz-app.wz-app';
  document.head.insertAdjacentHTML('beforeend', `<style id="dp-css">
  ${F} .admin-box:has(#dp-abas:not([hidden]))>h2{display:none!important}
  ${F} #dp-abas{position:sticky;top:0;z-index:6;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin:0 -28px 20px;padding:18px 28px;background:linear-gradient(115deg,#005c4b,#008069 55%,#10a37f);color:#fff}
  ${F} #dp-abas[hidden]{display:none}
  .dp-titulo h1{margin:0;font-size:22px;font-weight:800;color:#fff;text-align:left;letter-spacing:-.01em} .dp-titulo p{margin:2px 0 0;font-size:13px;opacity:.85;text-align:left}
  .dp-seg{display:flex;gap:2px;padding:4px;border-radius:24px;background:rgba(0,0,0,.22)}
  ${F} #dp-abas .dp-seg button{background:transparent!important;color:#fff!important;padding:8px 18px!important;border-radius:20px!important;font-size:13.5px}
  ${F} #dp-abas .dp-seg button.ativo{background:#fff!important;color:#00614f!important}

  .dp{display:grid;grid-template-columns:minmax(250px,300px) minmax(0,1fr) minmax(280px,350px);gap:18px;align-items:start;max-width:1360px;margin:0 auto;text-align:left}
  .dp [hidden]{display:none!important}
  .dp-card{background:#fff;border:1px solid #e6eaec;border-radius:18px;padding:18px;min-width:0;box-sizing:border-box;box-shadow:0 8px 24px -18px rgba(11,20,26,.35)}
  .dp header{display:flex;align-items:center;gap:8px;margin-bottom:14px}
  ${F} .dp h2{display:flex;align-items:center;gap:10px;margin:0;padding:0;border:0;font-size:16px;font-weight:700;color:#111b21;text-align:left}
  ${F} .dp h2::after{display:none}
  .dp h2 i{display:flex;width:26px;height:26px;border-radius:50%;align-items:center;justify-content:center;background:#d8fdd2;color:#006653;font-style:normal;font-size:13px}
  .dp h3{margin:20px 0 8px;font-size:12px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:#8696a0;text-align:left}
  .dp-i{width:19px;height:19px;flex:0 0 auto;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  ${F} .dp button{width:auto;margin:0;min-height:0;box-shadow:none;cursor:pointer;font-family:inherit}

  .dp-listas{position:sticky;top:104px;display:flex;flex-direction:column;max-height:calc(100vh - 128px)}
  .dp-busca-modelo{margin-top:10px} .dp-modelos .dp-vazio{grid-column:1/-1}
  .dp-busca{position:relative;margin-bottom:8px} .dp-busca svg{position:absolute;left:12px;top:9px;color:#8696a0;width:17px;height:17px}
  ${F} .dp .dp-busca input{width:100%;box-sizing:border-box;margin:0;height:36px;padding:6px 12px 6px 38px;border:0;border-radius:18px;background:#f0f2f5;font-size:13.5px}
  ${F} .dp .dp-nova{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:9px;border:1.5px dashed #9fd5c7;border-radius:12px;background:#f3fbf8;color:#008069;font-weight:700;font-size:13.5px}
  #cp-rows{overflow-y:auto;margin:6px -8px -8px;padding:0 8px 8px}
  .dp #cp-rows h4{margin:14px 0 4px;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#8696a0;text-align:left}
  .dp-lin{display:flex;align-items:center;border-radius:12px;border:1.5px solid transparent;margin-bottom:2px}
  .dp-lin:hover{background:#f5f7f8} .dp-lin.ativo{background:#e7f8f2;border-color:#00a884}
  ${F} .dp .dp-item{display:flex;flex:1;min-width:0;align-items:center;gap:11px;padding:8px;border:0;background:none;color:#111b21;text-align:left}
  .dp-item>span:last-child{min-width:0} .dp-item b{display:block;font-size:13.5px;line-height:1.3;font-weight:600} .dp-item small{display:block;font-size:12px;color:#667781}
  .dp-bola{display:flex;flex:0 0 38px;height:38px;border-radius:50%;align-items:center;justify-content:center}
  .dp-acoes{display:none;padding-right:4px} .dp-lin:hover .dp-acoes,.dp-lin:focus-within .dp-acoes,.dp-lin.ativo .dp-acoes{display:flex}
  ${F} .dp .dp-acao{display:flex;width:30px;height:30px;padding:0;align-items:center;justify-content:center;border:0;border-radius:50%;background:none;color:#667781}
  .dp-acao svg{width:16px;height:16px}
  ${F} .dp .dp-acao:hover{background:#dff3ed;color:#008069} ${F} .dp .dp-acao.excluir:hover{background:#fdeaea;color:#b42318}
  .dp-vazio{margin:0;padding:14px 4px;color:#8696a0;font-size:13px}

  .dp-publico{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
  .dp-publico div{padding:12px 14px;border-radius:14px;background:#f0f2f5} .dp-publico b{display:block;font-size:24px;line-height:1.1;font-weight:800;color:#111b21} .dp-publico span{font-size:12px;color:#667781}
  .dp-publico .verde{background:#e2f7ee} .dp-publico .verde b{color:#00755f} .dp-publico .ambar{background:#fdf3e1} .dp-publico .ambar b{color:#96620c}
  #cp-contagem{margin:6px 0 0;font-size:12.5px;color:#667781;min-height:4px}
  .dp-modelos{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px;margin-top:0;max-height:276px;overflow-y:auto;padding:2px}
  ${F} .dp .dp-modelo{display:flex;flex-direction:column;gap:5px;align-items:stretch;justify-content:flex-start;height:68px;padding:11px 13px;border:1.5px solid #e6eaec;border-radius:14px;background:#fff;color:#111b21;text-align:left;overflow:hidden}
  ${F} .dp .dp-modelo:hover{border-color:#9fd5c7} ${F} .dp .dp-modelo.ativo{border-color:#00a884;background:#e7f8f2;box-shadow:0 0 0 3px rgba(0,168,132,.15)}
  .dp-modelo b{font-size:13.5px;overflow-wrap:anywhere;line-height:17px} .dp-modelo small{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:12px;line-height:16px;color:#667781;font-weight:400}
  .dp label{display:block;margin:12px 0 0;font-size:12px;font-weight:700;color:#54656f;text-align:left}
  .dp label small{display:block;margin-top:4px;font-weight:400;color:#8696a0}
  ${F} .dp :is(input[type=datetime-local],input[data-k]:not([type=hidden]),input[data-k][type=text],textarea){display:block;width:100%;max-width:none;box-sizing:border-box;margin:5px 0 0;padding:10px 12px;border:1px solid #d1d7db;border-radius:12px;background:#fff;font-size:14px;color:#111b21}
  ${F} .dp input[data-k][type=hidden]{display:none}
  ${F} .dp :is(input,textarea):focus{outline:2px solid #00a884;outline-offset:-1px}
  ${F} .dp textarea{line-height:1.45;resize:vertical}
  .dp .dp-anexo{display:flex;align-items:center;gap:10px;padding:13px 14px;border:1.5px dashed #c5d0d5;border-radius:12px;cursor:pointer;font-size:13px}
  .dp-anexo input{position:absolute;width:1px;height:1px;opacity:0}
  .dp-anexo span{overflow-wrap:anywhere}
  .dp-opcoes{display:flex;flex-wrap:wrap;gap:8px}
  ${F} .dp .dp-opcoes button{display:flex;align-items:center;gap:7px;padding:9px 16px;border:1.5px solid #e0e5e7;border-radius:22px;background:#fff;color:#3b4a54;font-size:13.5px;font-weight:600}
  ${F} .dp .dp-opcoes button.ativo{border-color:#00a884;background:#d8fdd2;color:#00533f}
  ${F} .dp .dp-opcoes button:disabled{opacity:.4;cursor:default}
  ${F} .dp .dp-volta{display:none;padding:4px;border:0;background:none;color:#111b21}

  .dp-lado{position:sticky;top:104px;min-width:0}
  .dp-fone{overflow:hidden;border-radius:22px;border:6px solid #1f2c33;background:#efeae2;box-shadow:0 18px 40px -22px rgba(11,20,26,.55)}
  .dp-fone-topo{display:flex;align-items:center;gap:10px;padding:10px 12px;background:#008069;color:#fff}
  .dp-fone-topo>span{display:flex;width:34px;height:34px;border-radius:50%;align-items:center;justify-content:center;background:#d8fdd2;color:#00533f;font-size:12px;font-weight:800}
  .dp-fone-topo b{display:block;font-size:13.5px} .dp-fone-topo small{display:block;font-size:11.5px;opacity:.85}
  .dp-fone-tela{height:clamp(240px,calc(100vh - 330px),460px);overflow-y:auto;padding:14px 12px;box-sizing:border-box}
  .dp-fone-tela>p{margin:80px 12px 0;text-align:center;font-size:13px;color:#667781}
  .dp-balao{display:flow-root;margin-right:18px;padding:7px 9px 6px;border-radius:0 8px 8px 8px;background:#fff;box-shadow:0 1px 1px rgba(11,20,26,.14);font-size:13.8px;line-height:19px;color:#111b21;overflow-wrap:anywhere}
  .dp-balao .wz-meta{float:right;margin:4px 0 0 10px;font-size:11px;color:#8696a0}
  ${F} .dp .dp-enviar{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;height:50px;margin-top:14px;border:0;border-radius:26px;background:#00a884;color:#fff;font-size:15.5px;font-weight:700;box-shadow:0 10px 20px -10px rgba(0,128,105,.8)}
  ${F} .dp .dp-enviar:hover{background:#008f70}
  ${F} .dp .dp-enviar:disabled{background:#c9d3d7;box-shadow:none;cursor:default}
  .dp-falta{margin:8px 0 0;text-align:center;font-size:12.5px;color:#667781}

  /* histórico */
  ${F} #aba-com .wa-grade{grid-template-columns:minmax(0,820px)}
  ${F} #aba-com .wa-card{border:1px solid #e6eaec;border-radius:18px;box-shadow:0 8px 24px -18px rgba(11,20,26,.35)}
  ${F} #aba-com .wa-item{padding:14px 18px;gap:12px}
  ${F} #aba-com .wa-item::before{content:"";flex:0 0 40px;height:40px;border-radius:50%;background:#d8fdd2 url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#00755f" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/></svg>')}") center/20px no-repeat}
  ${F} #detalhe .wz-b{display:flow-root;max-width:380px;align-self:auto;padding:7px 9px 6px;border-radius:8px;background:#d9fdd3}

  @media(max-width:1180px) and (min-width:901px){
    .dp{grid-template-columns:minmax(240px,280px) minmax(0,1fr)}
    .dp-lado{grid-column:2;position:static;width:100%;max-width:400px;justify-self:center}
    .dp-listas{grid-row:span 2}
    .dp-fone-tela{height:320px}
  }
  @media(max-width:900px){
    .dp{grid-template-columns:minmax(0,1fr)}
    .dp-listas{position:static;max-height:none}
    .dp[data-passo="1"] .dp-msg,.dp[data-passo="1"] .dp-lado,.dp[data-passo="2"] .dp-listas{display:none}
    .dp-lado{position:static}
    .dp-acoes{display:flex}
    .dp-publico b{font-size:20px} .dp-publico div{padding:10px}
    .dp-fone-tela{height:auto;min-height:200px}
    ${F} .dp .dp-volta{display:flex}
    ${F} #dp-abas{margin:0 -12px 14px;padding:14px 16px}
    .dp-titulo p{display:none}
    ${F} .dp :is(input,textarea){font-size:16px!important}
  }
  </style>`);
})();
