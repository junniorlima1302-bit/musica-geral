// Tela WhatsApp. Tokens ficam só no servidor: tudo passa por /api/whatsapp.
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
  const TIPOS = { disponibilidade: 'Disponibilidade', lembrete: 'Lembrete', escala: 'Escala', escala_repertorio: 'Escala + repertório', evento: 'Evento', personalizada: 'Personalizada' };
  const quandoFmt = (d) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Fortaleza', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

  let E = { membros: [], contatos: [], comunicacoes: [], faltando: [] };
  let modelos = [], compromissos = [], links = {}, filtroCom = 'todas', atual = null;
  const escolhidos = new Set();
  let celulas = new Set(), matriz = [];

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

  function aviso(html) { $('aviso').innerHTML = html; $('aviso').hidden = !html; }
  const contato = (id) => E.contatos.find(c => c.membro_id === String(id)) || {};
  const grupos = () => [...new Set(E.contatos.flatMap(c => c.grupos || []))].sort();
  const linkApp = () => E.app_url || location.origin;

  /* ───────── LISTA E DETALHE ───────── */
  const FILTROS = [
    ['todas', 'Todos', () => true],
    ['agendadas', 'Agendados', c => c.status === 'agendada'],
    ['enviadas', 'Enviados', c => c.status === 'enviada'],
    ['falhas', 'Com falha', c => c.status === 'falhou' || c.resumo.falhas > 0]
  ];
  // como cada disparo aparece na lista do histórico
  const SITUACAO = { agendada: ['Agendado', 'espera'], processando: ['Enviando', 'espera'], enviada: ['Enviado', 'ok'], falhou: ['Falhou', 'erro'], cancelada: ['Cancelado', ''] };
  const selo = (s) => `<span class="wa-pill ${(SITUACAO[s] || [s, ''])[1]}">${esc((SITUACAO[s] || [s])[0])}</span>`;
  const LIXEIRA = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>';
  const pill = (s) => {
    const cls = { enviada: 'ok', entregue: 'ok', lida: 'ok', falhou: 'erro', sem_telefone: 'erro', optout: 'erro', agendada: 'espera', processando: 'espera' }[s] || '';
    const nome = { sem_telefone: 'sem telefone', optout: 'pediu para parar' }[s] || s;
    return `<span class="wa-pill ${cls}">${esc(nome)}</span>`;
  };

  function renderLista() {
    $('filtros-com').innerHTML = FILTROS.map(f => `<button data-f="${f[0]}" class="${f[0] === filtroCom ? 'ativo' : ''}">${f[1]}</button>`).join('');
    const itens = E.comunicacoes.filter(FILTROS.find(f => f[0] === filtroCom)[2]);
    $('lista').innerHTML = itens.map(c => `
      <div class="wa-item" data-id="${c.id}">
        <div class="wa-item-txt">
          <b>${esc(c.titulo)}</b>
          <small>${c.status === 'agendada' ? 'Sai em ' : ''}${quandoFmt(c.agendada_para)}${c.status !== 'agendada' && c.resumo.total ? ` · ${c.resumo.enviadas} de ${c.resumo.total} enviada(s)` : ''}</small>
        </div>
        ${selo(c.status)}
        <button type="button" class="wa-lixo" data-apagar="${c.id}" title="Apagar" aria-label="Apagar ${esc(c.titulo)}">${LIXEIRA}</button>
      </div>`).join('') || '<div class="wa-vazio">Nenhum disparo aqui.</div>';
  }

  // lista e detalhe ocupam a mesma coluna: um de cada vez
  const mostrarDetalhe = (sim) => $('detalhe').closest('.wa-grade').classList.toggle('aberto', sim);
  const voltar = () => { atual = null; mostrarDetalhe(false); };

  async function apagar(id) {
    const c = E.comunicacoes.find(x => x.id === id);
    if (!c || !await dlgConfirmar(`Apagar o disparo "${c.titulo}"?\n\nEle sai do histórico e das conversas deste app${c.status === 'agendada' ? ' e não será enviado' : ''}. O que já chegou no celular das pessoas continua lá.`)) return;
    // some da tela na hora; o servidor apaga em segundo plano
    const antes = E.comunicacoes;
    E.comunicacoes = antes.filter(x => x.id !== id); voltar(); renderLista();
    try { await api('apagar', { id }); carregar().catch(() => {}); }
    catch (e) { E.comunicacoes = antes; renderLista(); alert('Não foi possível apagar: ' + e.message); }
  }

  async function abrirDetalhe(id) {
    atual = id;
    const c = E.comunicacoes.find(x => x.id === id);
    if (!c) return voltar();
    mostrarDetalhe(true);
    $('detalhe').innerHTML = '<div class="wa-vazio">Carregando...</div>';
    let d;
    try { d = (await api('detalhes', { id })).destinatarios; }
    catch (e) { $('detalhe').innerHTML = `<button type="button" class="wa-voltar" data-voltar>‹ Voltar</button><div class="wa-vazio">${esc(e.message)}</div>`; return; }
    if (atual !== id) return;
    const bruto = c.modo === 'texto' ? c.mensagem : previaModelo(c.modelo);
    // preenche o que é igual para todos; {{nome}} muda por pessoa
    const corpo = bruto.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (x, k) => (c.contexto || {})[k] || x);
    $('detalhe').innerHTML = `
      <button type="button" class="wa-voltar" data-voltar>‹ Todos os disparos</button>
      <h3>${esc(c.titulo)}</h3>
      ${selo(c.status)}<span class="wa-pill">${TIPOS[c.tipo]}</span>
      <div class="wa-rotulo">Data e hora</div>${quandoFmt(c.agendada_para)}
      ${c.erro ? `<div class="wa-aviso" style="margin-top:10px">${esc(c.erro)}</div>` : ''}
      <div class="wa-rotulo">Mensagem</div>${c.modo !== 'texto' && c.modelo && window.wzCartao
        ? `<div class="wz-b minha modelo">${window.wzCartao(window.wzPartes(c.modelo.componentes, t => t.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (x, k) => { const v = (c.modelo.parametros || {})[k] || x; return v.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (y, n) => (c.contexto || {})[n] || y); })))}</div>`
        : `<div class="wa-balao">${esc(corpo)}</div>`}
      ${(c.anexos || []).length ? '<div class="wa-rotulo">Anexos</div>' + c.anexos.map(a => `<a href="${esc(a.url)}" target="_blank" rel="noopener">${esc(a.nome)}</a>`).join('<br>') : ''}
      <div class="wa-rotulo">Destinatários (${d.length})${c.resumo.total ? ` · ${c.resumo.lidas} lidas · ${c.resumo.respostas} respostas · ${c.resumo.falhas} falhas` : ''}</div>
      ${d.map(x => `<div class="wa-linha"><div>${esc(x.nome)}<small>${esc(x.erro || (x.resposta ? 'Resposta: ' + x.resposta : x.telefone || ''))}</small></div>${pill(x.status)}</div>`).join('') || '<div class="wa-vazio">Ninguém.</div>'}
      <div class="wa-acoes">
        ${c.status === 'agendada' ? `<button class="wa-btn perigo" data-cancelar="${c.id}">Cancelar agendamento</button>` : ''}
        <button class="wa-btn sec" data-atualizar="${c.id}">Atualizar</button>
        <button class="wa-btn perigo" data-apagar="${c.id}">Apagar</button>
      </div>`;
  }

  /* ───────── CONTATOS ───────── */
  function renderContatos() {
    const t = norm($('busca-contato').value);
    const com = E.membros.filter(m => contato(m.id).telefone).length;
    $('resumo-contatos').textContent = `${com} de ${E.membros.length} membros com telefone.`;
    $('contatos').innerHTML = E.membros.filter(m => !t || norm(m.nome).includes(t)).map(m => {
      const c = contato(m.id);
      return `<div class="wa-contato" data-id="${esc(m.id)}">
        <div><b>${esc(m.nome)}</b><br><small>${esc(m.ministerio)}${c.optout ? ' · pediu para parar' : ''}</small></div>
        <div class="wa-campo"><input type="tel" class="c-tel" placeholder="Telefone" value="${esc(c.telefone || '')}"></div>
        <button class="wa-btn sec" data-salvar>Salvar</button>
        <button class="wa-btn" data-mensagem style="visibility:${c.telefone ? 'visible' : 'hidden'}">Mensagem</button>
      </div>`;
    }).join('') || '<div class="wa-vazio">Nenhum membro.</div>';
  }

  async function salvarContato(linha, botao) {
    botao.disabled = true;
    try {
      const { contato: novo } = await api('salvar_contato', {
        membro_id: linha.dataset.id,
        telefone: linha.querySelector('.c-tel').value
      });
      E.contatos = E.contatos.filter(c => c.membro_id !== novo.membro_id).concat({ ...contato(novo.membro_id), ...novo });
      linha.querySelector('.c-tel').value = novo.telefone || '';
      botao.textContent = 'Salvo';
      linha.querySelector('[data-mensagem]').style.visibility = novo.telefone ? 'visible' : 'hidden';
      $('resumo-contatos').textContent = `${E.membros.filter(m => contato(m.id).telefone).length} de ${E.membros.length} membros com telefone.`;
    } catch (e) { alert(e.message); botao.textContent = 'Salvar'; }
    botao.disabled = false;
  }

  /* ───────── MODELOS ───────── */
  const variaveis = (t) => [...String(t || '').matchAll(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi)].map(m => m[1]).filter((v, i, a) => a.indexOf(v) === i);
  // ordem das variáveis numeradas nos modelos sugeridos (MODELOS-WHATSAPP.md)
  const PADRAO = {
    disponibilidade: ['{{nome}}', '{{mes}}', '{{link_app}}/identificacao.html'],
    lembrete: ['{{nome}}', '{{mes}}', '{{link_app}}/identificacao.html'],
    escala: ['{{nome}}', '{{servico}}', '{{data}}', '{{horario}}', '{{link_escala}}'],
    escala_repertorio: ['{{servico}}', '{{data}}', '{{coordena}}', '{{auxilia}}', '{{vocal_fem}}', '{{vocal_masc}}', '{{instrumental}}', '{{salmo}}', '{{ag}}', '{{chegada}}'],
    evento: ['{{nome}}', '{{servico}}', '{{data}}'],
    personalizada: ['{{nome}}']
  };

  const opcoesModelos = () => '<option value="">Escolha o modelo...</option>' +
    modelos.map((m, i) => `<option value="${i}">${esc(m.name)} (${esc(m.language)})</option>`).join('');

  function camposDoModelo(alvo, indice, tipo) {
    const m = modelos[indice];
    if (!m) { alvo.innerHTML = ''; return; }
    const texto = m.components.filter(c => c.type === 'BODY' || (c.type === 'HEADER' && c.format === 'TEXT')).map(c => c.text).join(' ');
    const dinamico = m.components.some(c => c.type === 'BUTTONS' && c.buttons.some(b => b.type === 'URL' && /\{\{/.test(b.url)));
    alvo.innerHTML = variaveis(texto).map(k => {
      const valor = /^\d+$/.test(k) ? (PADRAO[tipo] || [])[+k - 1] || '' : '{{' + k + '}}';
      return `<div class="wa-campo"><label>Variável {{${esc(k)}}}</label><input type="text" data-param="${esc(k)}" value="${esc(valor)}"></div>`;
    }).join('') + (dinamico ? '<div class="wa-campo"><label>Complemento do link do botão</label><input type="text" data-sufixo></div>' : '');
  }

  function lerModelo(select, alvo) {
    const m = modelos[select.value];
    if (!m) return null;
    const parametros = {};
    alvo.querySelectorAll('[data-param]').forEach(i => parametros[i.dataset.param] = i.value);
    const s = alvo.querySelector('[data-sufixo]');
    // escala digitada: manda o texto já preenchido
    if (alvo.id === 'f-params' && $('f-tipo').value === 'escala_repertorio') {
      Object.keys(parametros).forEach(k => parametros[k] = preencherEscala(parametros[k]));
    }
    return { nome: m.name, idioma: m.language, componentes: m.components, parametros, sufixo_url: s ? s.value : '' };
  }

  function previaModelo(m) {
    if (!m) return 'Escolha um modelo aprovado.';
    return (m.componentes || []).map(c => {
      if (c.type === 'BUTTONS') return c.buttons.map(b => '[' + b.text + ']').join(' ');
      if (c.type === 'HEADER' && c.format !== 'TEXT') return c.format === 'IMAGE' ? '[imagem]' : '[documento]';
      return String(c.text || '').replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (x, k) => m.parametros[k] || x);
    }).join('\n\n');
  }

  /* ───────── NOVA COMUNICAÇÃO ───────── */
  const TEXTOS = {
    disponibilidade: 'Olá, {{nome}}!\n\n🎵 Disponibilidade de {{mes}}\n\nJá está aberto o período para informar sua disponibilidade.\n\nResponda por aqui ou abra o aplicativo: {{link_app}}/identificacao.html',
    lembrete: 'Olá, {{nome}}! Ainda não recebemos sua disponibilidade de {{mes}}.\n\n{{link_app}}/identificacao.html',
    escala: 'Olá, {{nome}}!\n\nVocê está escalado para: {{servico}}.\n\n📅 {{data}}\n🕐 {{horario}}\n\nEscala: {{link_escala}}',
    escala_repertorio: 'Segue a escala de *{{servico}}*, dia {{data}}.\n\n*COORDENA:* {{coordena}}\n*AUXILIA:* {{auxilia}}\n*VOCAL FEMININO:* {{vocal_fem}}\n*VOCAL MASCULINO:* {{vocal_masc}}\n*INSTRUMENTAL:* {{instrumental}}\n\n*SALMO:* {{salmo}}\n*A.G:* {{ag}}\n\nNosso horário de chegada é às {{chegada}}. Por favor, não se atrase!',
    evento: '🎶 Olá, {{nome}}! Teremos {{servico}} no dia {{data}}.\n\nVocê possui disponibilidade? Responda TENHO DISPONIBILIDADE ou NÃO POSSO.\n\n{{link_app}}',
    personalizada: 'Olá, {{nome}}!\n\n'
  };

  const mesNome = () => { const m = +($('f-mes').value || '').slice(5, 7); return MESES[m - 1] || ''; };

  function linkVisualizador(url, titulo) {
    if (!url) return '';
    return linkApp() + '/visualizador.html?' + new URLSearchParams({ u: url, t: titulo, b: 'index.html' }).toString();
  }

  const NOMES = ['coordena', 'auxilia', 'vocal_fem', 'vocal_masc', 'instrumental', 'salmo', 'ag'];
  function camposEscala() {
    const c = {};
    NOMES.forEach(k => c[k] = $('f-' + k).value.trim() || '—'); // a Meta não aceita variável vazia
    const [h, min] = $('f-chegada').value.split(':');
    c.chegada = h ? +h + 'h' + (min === '00' ? '' : min) : '—';
    return c;
  }
  function preencherEscala(texto) {
    const c = contexto();
    return String(texto).replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (x, k) => (k !== 'nome' && c[k]) || x);
  }

  function contexto() {
    const tipo = $('f-tipo').value;
    const ehEscala = tipo === 'escala' || tipo === 'escala_repertorio';
    return {
      ...(tipo === 'escala_repertorio' ? camposEscala() : {}),
      servico: $('f-servico').value.trim(), data: $('f-data').value.trim(), horario: $('f-horario').value.trim(),
      mes: mesNome(), mes_ref: $('f-mes').value, link_app: linkApp(),
      link_escala: ehEscala ? linkVisualizador($('f-url-escala').value.trim(), 'Escala') : '',
      link_repertorio: tipo === 'escala_repertorio' ? linkVisualizador($('f-url-rep').value.trim(), 'Repertório') : ''
    };
  }

  function filtroDestinatarios() {
    const d = $('f-dest').value;
    if (d === 'pessoas' || d === 'escalados') return { tipo: 'pessoas', ids: [...escolhidos] };
    if (d === 'grupo') return { tipo: 'grupo', grupo: $('f-grupo').value };
    if (d === 'ministerio') return { tipo: 'ministerio', ministerio: $('f-ministerio').value };
    if (d === 'sem_resposta') return { tipo: 'sem_resposta', comunicacao_id: $('f-evento').value };
    return { tipo: 'pendentes', mes_ref: $('f-mes').value };
  }

  function atualizarPreviaTexto() {
    const c = contexto(), vars = { ...c, nome: 'Maria' };
    const bruto = $('f-modo').value === 'texto' ? $('f-mensagem').value : previaModelo(lerModelo($('f-modelo'), $('f-params')));
    $('balao').textContent = bruto.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (m, k) => vars[k.toLowerCase()] || m);
  }

  let pedidoPrevia = 0, timerPrevia;
  function atualizarPreviaDest() {
    clearTimeout(timerPrevia);
    const meu = ++pedidoPrevia;
    timerPrevia = setTimeout(async () => {
      const f = filtroDestinatarios();
      if (f.tipo === 'pessoas' && !f.ids.length) { $('previa').textContent = 'Ninguém selecionado.'; return; }
      try {
        const { destinatarios: d } = await api('previa', { filtro: f });
        if (meu !== pedidoPrevia) return;
        const sem = d.filter(x => !x.tem_telefone);
        $('previa').textContent = `${d.length} pessoa(s)` +
          (sem.length ? ` · ${sem.length} sem telefone: ${sem.slice(0, 8).map(x => x.nome).join(', ')}${sem.length > 8 ? '...' : ''}` : '') +
          ($('f-modo').value === 'texto' ? ` · ${d.filter(x => x.janela).length} com janela de 24h aberta` : '');
      } catch (e) { if (meu === pedidoPrevia) $('previa').textContent = e.message; }
    }, 350);
  }

  function renderPessoas() {
    const t = norm($('busca-pessoa').value);
    const escalados = $('f-dest').value === 'escalados';
    const lista = E.membros.filter(m => !t || norm(m.nome).includes(t))
      .sort((a, b) => escalados ? escolhidos.has(String(b.id)) - escolhidos.has(String(a.id)) : 0);
    $('pessoas').innerHTML = lista.map(m => `<label><input type="checkbox" value="${esc(m.id)}" ${escolhidos.has(String(m.id)) ? 'checked' : ''}>
      ${esc(m.nome)}${contato(m.id).telefone ? '' : ' <span class="wa-pill erro">sem telefone</span>'}</label>`).join('');
  }

  function ajustarCampos() {
    const tipo = $('f-tipo').value, dest = $('f-dest').value;
    const ehEscala = tipo === 'escala' || tipo === 'escala_repertorio';
    const digitada = tipo === 'escala_repertorio';
    $('bloco-nomes').hidden = !digitada;
    $('campo-comp').hidden = digitada;
    $('campo-horario').hidden = digitada;
    $('campo-mes').hidden = digitada;
    $('f-params').hidden = digitada;
    $('rotulo-anexo').textContent = digitada ? 'Foto do repertório (JPG ou PNG)' : 'Anexo (imagem ou PDF)';
    $('bloco-planilha').hidden = tipo !== 'escala' && dest !== 'escalados';
    $('campo-url-rep').hidden = true;
    $('bloco-escalados').hidden = dest !== 'escalados';
    $('bloco-pessoas').hidden = dest !== 'pessoas' && dest !== 'escalados';
    $('bloco-grupo').hidden = dest !== 'grupo';
    $('bloco-ministerio').hidden = dest !== 'ministerio';
    $('bloco-evento').hidden = dest !== 'sem_resposta';
    $('bloco-modelo').hidden = $('f-modo').value !== 'modelo';
    $('bloco-texto').hidden = $('f-modo').value !== 'texto';
    $('marca-lembrete').hidden = !['disponibilidade', 'evento'].includes(tipo);
    $('bloco-quando').hidden = !$('f-agendar').checked;
    $('bloco-lembrete').hidden = $('marca-lembrete').hidden || !$('f-lembrar').checked;
    $('btn-enviar').textContent = $('f-agendar').checked ? 'Agendar' : 'Enviar agora';
  }

  function aoMudarTipo() {
    const tipo = $('f-tipo').value;
    $('f-mensagem').value = TEXTOS[tipo];
    $('f-titulo').value = TIPOS[tipo] + (tipo === 'disponibilidade' || tipo === 'lembrete' ? ' de ' + mesNome() : '');
    $('f-dest').value = { disponibilidade: 'ministerio', lembrete: 'pendentes', escala: 'escalados', escala_repertorio: 'pessoas', evento: 'grupo', personalizada: 'pessoas' }[tipo];
    escolhidos.clear(); celulas.clear(); matriz = []; $('planilha').hidden = true; $('nao-reconhecidos').textContent = '';
    camposDoModelo($('f-params'), $('f-modelo').value, tipo);
    renderPessoas(); ajustarCampos(); atualizarPreviaTexto(); atualizarPreviaDest();
  }

  async function preencherLinks() {
    const [ano, mes] = $('f-mes-escala').value.split('-').map(Number);
    $('f-url-escala').value = await linkDaPlanilha('links_escalas', 'escala.html', ano, mes);
    $('f-url-rep').value = await linkDaPlanilha('links_repertorios', 'repertorios.html', ano, mes);
    atualizarPreviaTexto();
  }

  // 1º o link cadastrado em "Links"; 2º o link fixo que já está na página de escala/repertório
  const paginas = {};
  async function linkDaPlanilha(coluna, pagina, ano, mes) {
    const doBanco = ((links[coluna] || {})[ano] || {})[mes];
    if (doBanco) return doBanco;
    try {
      paginas[pagina] = paginas[pagina] || await (await fetch(pagina)).text();
      const bloco = paginas[pagina].match(new RegExp('\\b' + ano + ':\\s*\\{([\\s\\S]*?)\\}'));
      const linha = bloco && bloco[1].match(new RegExp('(?:^|[\\s,{])' + mes + ":\\s*'(https://docs\\.google\\.com/[^']+)'"));
      return linha ? linha[1] : '';
    } catch (e) { return ''; }
  }

  /* ───────── PLANILHA: marcar o serviço e reconhecer os nomes ───────── */
  function tabelaParaMatriz(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const tabela = doc.querySelector('table');
    if (!tabela) throw new Error('A planilha não trouxe tabela');
    doc.querySelectorAll('.freezebar-cell').forEach(x => x.remove()); // linhas/colunas congeladas do Google
    doc.querySelectorAll('br').forEach(b => b.replaceWith('\n'));
    const m = [];
    [...tabela.querySelectorAll('tbody tr')].forEach((tr, i) => {
      m[i] = m[i] || [];
      let col = 0;
      [...tr.children].filter(c => c.tagName === 'TD').forEach(td => {
        while (m[i][col] !== undefined) col++;
        const cs = +td.getAttribute('colspan') || 1, rs = +td.getAttribute('rowspan') || 1;
        for (let r = 0; r < rs; r++) for (let c = 0; c < cs; c++) {
          m[i + r] = m[i + r] || [];
          m[i + r][col + c] = r || c ? '' : td.textContent.trim();
        }
        col += cs;
      });
    });
    const largura = Math.max(...m.map(l => l.length));
    while (m.length && m[m.length - 1].every(c => !c)) m.pop();
    return m.map(l => Array.from({ length: largura }, (_, i) => l[i] || ''));
  }

  const letra = (i) => (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + i % 26);

  function desenharPlanilha() {
    const rolagem = [$('planilha').scrollLeft, $('planilha').scrollTop];
    $('planilha').innerHTML = '<table><tr><th></th>' + matriz[0].map((_, j) => `<th data-col="${j}">${letra(j)}</th>`).join('') + '</tr>' +
      matriz.map((l, i) => `<tr><th data-lin="${i}">${i + 1}</th>` + l.map((c, j) => `<td data-c="${i},${j}" class="${celulas.has(i + ',' + j) ? 'sel' : ''}">${esc(c)}</td>`).join('') + '</tr>').join('') + '</table>';
    [$('planilha').scrollLeft, $('planilha').scrollTop] = rolagem;
  }

  async function abrirPlanilha() {
    let url;
    try { url = new URL($('f-url-escala').value.trim()); } catch (e) { alert('Informe o link da escala.'); return; }
    if (/\/pubhtml\/?$/.test(url.pathname)) {
      const gid = url.searchParams.get('gid') || '0';
      url = new URL(url.origin + url.pathname.replace(/\/pubhtml\/?$/, '/pubhtml/sheet') + '?headers=false&gid=' + gid);
    }
    const b = $('btn-planilha');
    b.disabled = true; b.textContent = 'Abrindo...';
    try {
      const r = await fetch('/api/planilha?u=' + encodeURIComponent(url.href));
      if (!r.ok) throw new Error('Não foi possível abrir a planilha (' + r.status + ')');
      matriz = tabelaParaMatriz(await r.text());
      if (!matriz.length) throw new Error('Planilha vazia');
      celulas.clear(); $('planilha').hidden = false; desenharPlanilha();
    } catch (e) { alert(e.message); }
    b.disabled = false; b.textContent = 'Abrir planilha da escala';
  }

  function reconhecer() {
    // apelidos: nome na planilha, nome completo, primeiro+último e primeiro nome (só se for único)
    const mapa = new Map();
    const add = (k, id) => { k = norm(k); if (k) mapa.set(k, mapa.has(k) && mapa.get(k) !== id ? null : id); };
    E.membros.forEach(m => {
      const id = String(m.id), p = String(m.nome).trim().split(/\s+/);
      [...new Set([m.nome, p[0], p.length > 1 ? p[0] + ' ' + p[p.length - 1] : ''])].forEach(k => add(k, id));
    });
    E.contatos.forEach(c => { if (c.nome_escala) mapa.set(norm(c.nome_escala), c.membro_id); });
    escolhidos.clear();
    const fora = new Set();
    celulas.forEach(chave => {
      const [i, j] = chave.split(',').map(Number);
      String(matriz[i][j]).split(/[\n,;\/+&|]| e | - |:/i).forEach(parte => {
        const limpa = parte.replace(/\(.*?\)/g, '').trim();
        const k = norm(limpa);
        if (!k || /^\d/.test(k)) return;
        if (mapa.get(k)) escolhidos.add(mapa.get(k)); else fora.add(limpa);
      });
    });
    $('nao-reconhecidos').textContent = fora.size
      ? 'Textos que não são um único membro (confira e marque abaixo se for alguém): ' + [...fora].slice(0, 30).join(', ') : '';
    renderPessoas(); atualizarPreviaDest();
  }

  function cliqueNaPlanilha(e) {
    const t = e.target;
    let chaves = [];
    if (t.dataset.c) chaves = [t.dataset.c];
    else if (t.dataset.col !== undefined) chaves = matriz.map((_, i) => i + ',' + t.dataset.col);
    else if (t.dataset.lin !== undefined) chaves = matriz[0].map((_, j) => t.dataset.lin + ',' + j);
    else return;
    const tirar = chaves.every(c => celulas.has(c));
    chaves.forEach(c => tirar ? celulas.delete(c) : celulas.add(c));
    desenharPlanilha(); reconhecer();
  }

  /* ───────── ENVIO ───────── */
  async function subirAnexo() {
    const f = $('f-anexo').files[0];
    if (!f) return [];
    const imagem = /^image\/(jpeg|png)$/.test(f.type);
    if (!imagem && f.type !== 'application/pdf') throw new Error('Anexe JPG, PNG ou PDF');
    if (f.size > (imagem ? 5 : 16) * 1024 * 1024) throw new Error(imagem ? 'Imagem acima de 5 MB' : 'PDF acima de 16 MB');
    const caminho = crypto.randomUUID() + (imagem ? (f.type === 'image/png' ? '.png' : '.jpg') : '.pdf');
    const { error } = await supabase.storage.from('whatsapp').upload(caminho, f, { contentType: f.type });
    if (error) throw new Error('Falha ao enviar o anexo: ' + error.message);
    return [{ tipo: imagem ? 'image' : 'document', nome: f.name, url: supabase.storage.from('whatsapp').getPublicUrl(caminho).data.publicUrl }];
  }

  const emFortaleza = (v) => v ? v + ':00-03:00' : null;

  async function enviar() {
    const tipo = $('f-tipo').value, modo = $('f-modo').value, agendar = $('f-agendar').checked;
    if (agendar && !$('f-quando').value) return alert('Escolha a data e a hora.');
    const lembrar = !$('marca-lembrete').hidden && $('f-lembrar').checked;
    if (lembrar && !$('f-lembrete').value) return alert('Escolha quando lembrar.');
    const texto = $('balao').textContent;
    if (tipo === 'escala' && !$('f-url-escala').value.trim()) return alert('Informe o link da escala.');
    if (tipo === 'escala_repertorio') {
      if (!$('f-servico').value.trim() || !$('f-data').value.trim() || !$('f-chegada').value) return alert('Preencha o serviço, a data e o horário de chegada.');
      const foto = $('f-anexo').files[0];
      if (!foto || !/^image\/(jpeg|png)$/.test(foto.type)) return alert('Anexe a foto do repertório (JPG ou PNG).');
      if (modo === 'modelo') {
        const comps = (modelos[$('f-modelo').value] || {}).components || [];
        const corpo = comps.find(c => c.type === 'BODY');
        if (!corpo || variaveis(corpo.text).length !== 10 || !comps.some(c => c.type === 'HEADER' && c.format === 'IMAGE'))
          return alert('Escolha o modelo da escala: cabeçalho de imagem e 10 variáveis.');
      }
    }
    if (!await dlgConfirmar((agendar ? 'Agendar' : 'Enviar agora') + ' esta comunicação?\n\n' + $('previa').textContent + '\n\n' + texto.slice(0, 400))) return;
    const b = $('btn-enviar');
    b.disabled = true; b.textContent = 'Enviando...';
    try {
      const r = await api('criar', {
        tipo, titulo: $('f-titulo').value, modo,
        mensagem: modo === 'texto' ? (tipo === 'escala_repertorio' ? preencherEscala($('f-mensagem').value) : $('f-mensagem').value) : null,
        modelo: modo === 'modelo' ? lerModelo($('f-modelo'), $('f-params')) : null,
        contexto: contexto(), anexos: await subirAnexo(), filtro: filtroDestinatarios(),
        agendar_para: agendar ? emFortaleza($('f-quando').value) : null,
        lembrete_em: lembrar ? emFortaleza($('f-lembrete').value) : null
      });
      $('modal').classList.remove('aberto');
      await carregar();
      abrirDetalhe(r.id);
      if (r.restam) alert(`Ainda faltam ${r.restam}. O agendador conclui nos próximos minutos.`);
    } catch (e) { alert(e.message); }
    b.disabled = false; ajustarCampos();
  }

  function abrirNova() {
    $('form').reset();
    $('f-mes').value = E.mes_ativo || '';
    $('f-mes-escala').value = E.mes_ativo || new Date().toISOString().slice(0, 7);
    carregarCompromissos();
    $('f-grupo').innerHTML = grupos().map(g => `<option>${esc(g)}</option>`).join('') || '<option value="">Nenhum grupo (crie uma lista em Disparos)</option>';
    $('f-ministerio').innerHTML = [...new Set(E.membros.map(m => m.ministerio).filter(Boolean))].map(m => `<option>${esc(m)}</option>`).join('');
    $('f-evento').innerHTML = E.comunicacoes.filter(c => c.tipo === 'evento' && c.status === 'enviada').map(c => `<option value="${c.id}">${esc(c.titulo)}</option>`).join('') || '<option value="">Nenhum evento enviado</option>';
    $('f-modelo').innerHTML = opcoesModelos();
    if (!modelos.length) $('f-modo').value = 'texto';
    aoMudarTipo(); preencherLinks();
    $('modal').classList.add('aberto');
  }

  let pedidoMes = 0;
  async function carregarCompromissos() {
    const meu = ++pedidoMes, mes = $('f-mes').value;
    compromissos = [];
    $('f-comp').innerHTML = '<option value="">Carregando...</option>';
    const { data } = mes
      ? await supabase.from('compromissos').select('nome, turno, mes_ref').eq('mes_ref', mes).order('ordem_grupo').order('ordem_item')
      : { data: [] };
    if (meu !== pedidoMes) return;
    compromissos = data || [];
    $('f-comp').innerHTML = `<option value="">${compromissos.length ? '—' : 'Nenhum compromisso neste mês'}</option>` +
      compromissos.map((c, i) => `<option value="${i}">${esc(c.nome)} — ${esc(c.turno)}</option>`).join('');
  }

  /* ───────── INÍCIO ───────── */
  async function carregar() {
    E = await api('estado');
    aviso(E.faltando.length ? '<b>Configuração incompleta.</b> Faltam variáveis na Vercel: ' + E.faltando.map(esc).join(', ') : '');
    $('url-webhook').textContent = linkApp() + '/api/whatsapp-webhook';
    renderLista(); renderContatos();
  }

  function eventos() {
    document.querySelectorAll('.aba').forEach(b => b.onclick = () => {
      document.querySelectorAll('.aba').forEach(x => x.classList.toggle('ativa', x === b));
      ['com', 'contatos', 'config'].forEach(a => $('aba-' + a).hidden = a !== b.dataset.aba);
      carregar().catch(e => aviso(esc(e.message)));
    });
    $('filtros-com').onclick = (e) => { if (e.target.dataset.f) { filtroCom = e.target.dataset.f; renderLista(); } };
    $('lista').onclick = (e) => {
      const lixo = e.target.closest('[data-apagar]'), i = e.target.closest('[data-id]');
      if (lixo) apagar(lixo.dataset.apagar);
      else if (i) abrirDetalhe(i.dataset.id);
    };
    $('detalhe').onclick = async (e) => {
      if (e.target.hasAttribute('data-voltar')) return voltar();
      const { cancelar, atualizar } = e.target.dataset;
      if (e.target.dataset.apagar) return apagar(e.target.dataset.apagar);
      try {
        if (cancelar && await dlgConfirmar('Cancelar este agendamento?')) { await api('cancelar', { id: cancelar }); await carregar(); abrirDetalhe(cancelar); }
        if (atualizar) { await carregar(); abrirDetalhe(atualizar); }
      } catch (err) { alert(err.message); }
    };
    $('busca-contato').oninput = renderContatos;
    $('contatos').onclick = (e) => {
      const linha = e.target.closest('[data-id]');
      if (e.target.hasAttribute('data-salvar')) salvarContato(linha, e.target);
      else if (e.target.hasAttribute('data-mensagem')) window.wzAbrirConversa(linha.dataset.id);
    };
    $('contatos').oninput = (e) => { const l = e.target.closest('[data-id]'); if (l) l.querySelector('[data-salvar]').textContent = 'Salvar'; };

    $('btn-nova').onclick = abrirNova;
    $('btn-fechar').onclick = () => $('modal').classList.remove('aberto');
    $('btn-enviar').onclick = enviar;
    $('btn-planilha').onclick = abrirPlanilha;
    $('planilha').onclick = cliqueNaPlanilha;
    $('f-tipo').onchange = aoMudarTipo;
    $('f-mes-escala').onchange = preencherLinks;
    $('f-mes').onchange = carregarCompromissos;
    $('f-comp').onchange = () => {
      const c = compromissos[$('f-comp').value];
      if (!c) return;
      const tudo = c.nome + ' ' + c.turno;
      const h = tudo.match(/\b(\d{1,2})\s?h(\d{2})?\b/i) || tudo.match(/\b(\d{1,2}):(\d{2})\b/);
      const d = tudo.match(/\b\d{1,2}\/\d{1,2}\b/);
      $('f-servico').value = c.nome;
      $('f-horario').value = h ? h[1] + 'h' + (h[2] || '') : '';
      $('f-data').value = d ? d[0] : '';
      $('f-titulo').value = TIPOS[$('f-tipo').value] + ' — ' + c.nome + (d && !c.nome.includes(d[0]) ? ' ' + d[0] : '');
      atualizarPreviaTexto();
    };
    $('busca-pessoa').oninput = renderPessoas;
    $('pessoas').onchange = (e) => { e.target.checked ? escolhidos.add(e.target.value) : escolhidos.delete(e.target.value); atualizarPreviaDest(); };
    $('f-modelo').onchange = () => camposDoModelo($('f-params'), $('f-modelo').value, $('f-tipo').value);
    $('form').addEventListener('input', (e) => {
      if (e.target.closest('#pessoas') || e.target.id === 'busca-pessoa') return;
      if ($('f-tipo').value === 'escala_repertorio' && ['f-servico', 'f-data'].includes(e.target.id)) {
        $('f-titulo').value = ['Escala —', $('f-servico').value.trim(), $('f-data').value.trim()].filter(Boolean).join(' ');
      }
      ajustarCampos(); atualizarPreviaTexto();
    });
    $('form').addEventListener('change', (e) => {
      if (['f-dest', 'f-grupo', 'f-ministerio', 'f-evento', 'f-mes', 'f-modo'].includes(e.target.id)) {
        if (e.target.id === 'f-dest') { escolhidos.clear(); celulas.clear(); if (matriz.length) desenharPlanilha(); renderPessoas(); }
        atualizarPreviaDest();
      }
      ajustarCampos(); atualizarPreviaTexto();
    });

    $('t-modelo').onchange = () => camposDoModelo($('t-params'), $('t-modelo').value, 'personalizada');
    $('t-enviar').onclick = async () => {
      const b = $('t-enviar'); b.disabled = true;
      try {
        await api('teste', { telefone: $('t-tel').value, modelo: lerModelo($('t-modelo'), $('t-params')) });
        alert('A Meta aceitou a mensagem. Confira no celular.');
      } catch (e) { alert(e.message); }
      b.disabled = false;
    };
  }

  async function iniciar() {
    const { data: sessao } = await supabase.auth.getSession();
    if (!sessao.session) { sessionStorage.setItem('voltar_whatsapp', '1'); location.href = 'login.html'; return; }
    const { data: eu } = await supabase.from('usuarios').select('papel').eq('id', sessao.session.user.id).single();
    if (!eu || eu.papel !== 'admin') { await dlgAvisar('Área restrita à coordenação (admin).'); location.href = 'dashboard.html'; return; }
    eventos();
    try {
      await carregar();
    } catch (e) {
      $('lista').innerHTML = '<div class="wa-vazio">Não foi possível carregar.</div>';
      aviso(esc(e.message) + '<br>Se for a primeira vez, rode o arquivo <b>supabase-whatsapp.sql</b> no Supabase.');
      return;
    }
    $('btn-nova').disabled = false;
    const [cfg, mods] = await Promise.all([
      supabase.from('configuracoes').select('links_escalas, links_repertorios').eq('id', 2).single(),
      api('modelos').catch(e => ({ modelos: [], erro: e.message }))
    ]);
    links = cfg.data || {};
    modelos = mods.modelos.filter(m => m.name.startsWith('mg_')); // esconde os exemplos da Meta
    $('t-modelo').innerHTML = opcoesModelos();
  }
  iniciar();
})();
