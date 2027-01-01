// Ações da tela WhatsApp (somente admin).
// POST /api/whatsapp { acao, ... }  Header: Authorization: Bearer <access_token>
const W = require('./_whatsapp');
const A = require('./_assistente');
const TIPOS = ['disponibilidade', 'lembrete', 'escala', 'escala_repertorio', 'evento', 'personalizada'];
const UUID = /^[0-9a-f-]{36}$/i;

const conferidos = new Map(); // sessão já conferida há menos de 1 minuto (só enquanto a função está ativa)
async function admin(req) {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return { status: 401, erro: 'sem sessão' };
  const visto = conferidos.get(token);
  if (visto && visto.ate > Date.now()) return { id: visto.id };
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const r = await fetch(`${W.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: chave, Authorization: `Bearer ${token}` } });
  if (!r.ok) return { status: 401, erro: 'sessão inválida' };
  const eu = await r.json();
  const p = await W.db(`usuarios?select=papel&id=eq.${encodeURIComponent(eu.id)}`);
  if (!p[0] || p[0].papel !== 'admin') return { status: 403, erro: 'acesso restrito à coordenação' };
  if (conferidos.size > 50) conferidos.clear();
  conferidos.set(token, { id: eu.id, ate: Date.now() + 60000 });
  return { id: eu.id };
}

// Listas = whatsapp_contatos.grupos (as mesmas das Campanhas e de Contatos).
// A linha reservada guarda os nomes, para a lista existir mesmo sem ninguém.
const LISTAS = '_listas';
const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const lerGrupos = () => W.dbTudo('whatsapp_contatos?select=membro_id,grupos&order=membro_id');
const nomesDasListas = (contatos) => [...new Set(contatos.flatMap(c => c.grupos || []))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

// grava numa única requisição só o que mudou; telefone e demais campos não são tocados
async function gravarGrupos(linhas) {
  if (!linhas.length) return;
  const agora = new Date().toISOString();
  await W.db('whatsapp_contatos?on_conflict=membro_id', {
    method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal',
    body: linhas.map(l => ({ membro_id: l.membro_id, grupos: l.grupos, atualizado_em: agora }))
  });
}

// comunicações que apontam para a lista (todas, ou só as dos status pedidos)
const comunicacoesDa = async (nome, status) => (await W.dbTudo(`whatsapp_comunicacoes?select=*${status ? `&status=in.(${status})` : ''}&order=id`))
  .filter(c => c.filtro && c.filtro.tipo === 'grupo' && c.filtro.grupo === nome);
const agendadasDa = (nome) => comunicacoesDa(nome, 'agendada,processando');

// data da linha, qualquer que seja o nome da coluna na tabela
const dataDe = (r) => Object.values(r).find(v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) || null;

// texto que a pessoa recebeu (texto livre ou modelo já preenchido)
function corpoEnviado(com, nome) {
  if (!com) return '';
  const vars = W.variaveisDe(com, nome);
  if (com.modo === 'texto') return W.preencher(com.mensagem, vars);
  const p = (com.modelo && com.modelo.parametros) || {};
  return ((com.modelo && com.modelo.componentes) || []).map(c => {
    if (c.type === 'BUTTONS') return c.buttons.map(b => '[' + b.text + ']').join(' ');
    return String(c.text || '').replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (x, k) => p[k] ? W.preencher(p[k], vars) : W.preencher(x, vars));
  }).filter(Boolean).join('\n\n');
}

// o mesmo modelo separado em partes, para a tela desenhar como o WhatsApp
function partesDoModelo(com, nome) {
  if (!com || com.modo === 'texto' || !com.modelo || !(com.modelo.componentes || []).length) return null;
  const vars = W.variaveisDe(com, nome), p = com.modelo.parametros || {};
  const cheio = (t) => String(t || '').replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (x, k) => p[k] ? W.preencher(p[k], vars) : W.preencher(x, vars));
  const c = (tipo) => com.modelo.componentes.find(x => x.type === tipo) || {};
  const h = c('HEADER');
  return {
    cabecalho: h.format === 'TEXT' || (!h.format && h.text) ? cheio(h.text) : '',
    corpo: cheio(c('BODY').text),
    rodape: String(c('FOOTER').text || ''),
    botoes: (c('BUTTONS').buttons || []).map(b => ({ tipo: b.type, texto: b.text }))
  };
}

async function contatoAberto(membro_id) {
  const [c] = await W.db(`whatsapp_contatos?select=telefone,ultima_msg_em,optout&membro_id=eq.${encodeURIComponent(String(membro_id || ''))}`);
  if (!c || !c.telefone) throw new Error('Contato sem telefone');
  if (c.optout) throw new Error('Esta pessoa pediu para não receber mensagens');
  if (!W.janelaAberta(c.ultima_msg_em)) throw new Error('Fora da janela de 24h: use um modelo aprovado');
  return c;
}

function mensagensDe(contato, nome, recebidas, enviadas, diretas, reacoes) {
  const chave = W.chaveTelefone(contato.telefone);
  const dele = recebidas.filter(r => W.chaveTelefone(r.telefone) === chave)
    .map(r => ({ id: r.wa_message_id, responde_a: r.responde_a, minha: false, texto: String(r.texto || ''), quando: dataDe(r),
      audio: r.texto === '[audio]' && r.midia ? r.midia.id : null }));
  const soltas = diretas.filter(r => W.chaveTelefone(r.telefone) === chave)
    .map(r => ({ id: r.wa_message_id, responde_a: r.responde_a, minha: true, texto: r.texto, quando: r.criado_em, status: r.status }));
  const minhas = enviadas.map(d => ({
    id: d.message_id, minha: true, texto: corpoEnviado(d.com, nome), modelo: partesDoModelo(d.com, nome), quando: d.enviado_em || d.tentado_em,
    status: d.status, erro: d.erro || null, anexos: (d.com && d.com.anexos) || []
  }));
  const todas = dele.concat(minhas, soltas);
  todas.forEach(x => x.reacoes = reacoes.filter(r => r.wa_message_id === x.id).map(r => r.emoji));
  return todas.sort((a, b) => new Date(a.quando || 0) - new Date(b.quando || 0));
}

// quem é de fora do coral não está em "membros" (sem a tabela ainda, segue vazio)
const deFora = () => W.dbTudo('coral_pessoas?select=id,nome&id=like.ext:*&order=id').catch(() => []);

// a Meta não aceita link na amostra: o arquivo é enviado a ela, que devolve um código
async function amostraNaMeta(url) {
  if (!String(url).startsWith(`${W.SUPABASE_URL}/storage/v1/object/public/whatsapp/`)) throw new Error('Arquivo de amostra inválido');
  const arquivo = await fetch(url);
  if (!arquivo.ok) throw new Error('Não consegui ler o arquivo de amostra');
  const dados = Buffer.from(await arquivo.arrayBuffer());
  const tipo = url.endsWith('.pdf') ? 'application/pdf' : url.endsWith('.png') ? 'image/png' : 'image/jpeg';
  const app = await W.graph('app');
  const envio = await W.graph(`${app.id}/uploads?file_length=${dados.length}&file_type=${encodeURIComponent(tipo)}`, {});
  const r = await fetch(`https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION || 'v27.0'}/${envio.id}`, {
    method: 'POST', headers: { Authorization: `OAuth ${process.env.WHATSAPP_ACCESS_TOKEN}`, file_offset: '0' }, body: dados
  });
  const j = await r.json().catch(() => ({}));
  if (!j.h) throw new Error('A Meta não aceitou o arquivo de amostra: ' + ((j.error && j.error.message) || r.status));
  return j.h;
}

const ACOES = {
  ...require('./_coral'),
  async estado() {
    const faltando = ['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_BUSINESS_ACCOUNT_ID',
      'WHATSAPP_VERIFY_TOKEN', 'WHATSAPP_APP_SECRET', 'CRON_SECRET'].filter(v => !process.env[v]);
    const [membros, contatos, comunicacoes, mes] = await Promise.all([
      W.dbTudo('membros?select=id,nome,ministerio&ativo=eq.true&pendente=not.is.true&order=nome'),
      W.dbTudo('whatsapp_contatos?select=*&order=membro_id'),
      // mensagens digitadas na aba Conversas não entram na lista de comunicações
      W.db('whatsapp_comunicacoes?select=*&contexto->>chat=is.null&order=agendada_para.desc&limit=100'),
      W.mesAtivo()
    ]);
    const ids = comunicacoes.map(c => c.id);
    const dest = ids.length
      ? await W.dbTudo(`whatsapp_destinatarios?select=comunicacao_id,status,resposta&comunicacao_id=in.(${ids.join(',')})&order=id`) : [];
    comunicacoes.forEach(c => {
      const d = dest.filter(x => x.comunicacao_id === c.id);
      c.resumo = {
        total: d.length,
        enviadas: d.filter(x => ['enviada', 'entregue', 'lida'].includes(x.status)).length,
        lidas: d.filter(x => x.status === 'lida').length,
        falhas: d.filter(x => ['falhou', 'sem_telefone', 'optout'].includes(x.status)).length,
        respostas: d.filter(x => x.resposta).length
      };
    });
    return { faltando, membros, contatos, comunicacoes, mes_ativo: mes, app_url: W.APP_URL };
  },

  async modelos() {
    const waba = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;
    if (!waba) throw new Error('WHATSAPP_BUSINESS_ACCOUNT_ID não configurado na Vercel');
    const j = await W.graph(`${waba}/message_templates?fields=name,language,status,category,components&limit=200`);
    return { modelos: (j.data || []).filter(m => m.status === 'APPROVED') };
  },

  async modelos_todos() {
    const waba = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;
    if (!waba) throw new Error('WHATSAPP_BUSINESS_ACCOUNT_ID não configurado na Vercel');
    const j = await W.graph(`${waba}/message_templates?fields=name,language,status,category,components,rejected_reason&limit=200`);
    return { modelos: (j.data || []).filter(m => !/^(hello_world|sample_)/.test(m.name)) }; // esconde os exemplos da Meta
  },

  // Gastos do mês: somente o que a API da Meta informa, sem cálculo por tabela de preços nem dados do banco.
  async custos({ mes }) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes || '')) throw new Error('Mês inválido');
    const waba = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;
    if (!waba) throw new Error('WHATSAPP_BUSINESS_ACCOUNT_ID não configurado na Vercel');
    const [a, m] = mes.split('-').map(Number);
    const proximo = `${m === 12 ? a + 1 : a}-${String(m % 12 + 1).padStart(2, '0')}-01`;
    const ini = Math.floor(new Date(`${mes}-01T00:00:00-03:00`) / 1000);
    const fim = Math.floor(Math.min(new Date(`${proximo}T00:00:00-03:00`), Date.now()) / 1000);
    if (fim <= ini) throw new Error('Esse mês ainda não começou');

    const conta = await W.graph(`${waba}?fields=currency,is_enabled_for_insights`);
    const j = await W.graph(`${waba}?fields=pricing_analytics.start(${ini}).end(${fim}).granularity(DAILY).metric_types(['COST','VOLUME']).dimensions(['PRICING_CATEGORY'])`);
    const categorias = {};
    let temCusto = true;
    for (const p of ((j.pricing_analytics || {}).data || []).flatMap(d => d.data_points || [])) {
      const c = categorias[p.pricing_category] || (categorias[p.pricing_category] = { volume: 0, custo: 0 });
      c.volume += Number(p.volume) || 0;
      if (p.cost === undefined) temCusto = false; else c.custo += Number(p.cost);
    }

    // por modelo: só existe se os insights de modelos estiverem ativados na conta
    let modelos = null, aviso = '';
    if (!conta.is_enabled_for_insights) aviso = 'Para ver entregas e custo por modelo, ative os insights de modelos no Gerenciador do WhatsApp.';
    else try {
      const lista = (await ACOES.modelos_todos()).modelos;
      const soma = {};
      for (let i = 0; i < lista.length; i += 10) {
        const ids = lista.slice(i, i + 10).map(x => x.id);
        let depois = '';
        do {
          const r = await W.graph(`${waba}/template_analytics?start=${mes}-01&end=${proximo}&use_waba_timezone=true&granularity=daily&metric_types=cost,delivered,read&template_ids=[${ids.join(',')}]&limit=500${depois ? '&after=' + encodeURIComponent(depois) : ''}`);
          for (const p of (r.data || []).flatMap(d => d.data_points || [])) {
            if (!String(p.start ? new Date(typeof p.start === 'number' ? p.start * 1000 : p.start).toISOString() : mes).startsWith(mes)) continue;
            const nome = (lista.find(x => String(x.id) === String(p.template_id)) || {}).name;
            const s = soma[nome] || (soma[nome] = { entregues: 0, custo: null });
            s.entregues += Number(p.delivered) || 0;
            const gasto = (p.cost || []).find(c => c.type === 'amount_spent');
            if (gasto && gasto.value !== undefined) s.custo = (s.custo || 0) + Number(gasto.value);
          }
          depois = r.paging && r.paging.next ? r.paging.cursors.after : '';
        } while (depois);
      }
      modelos = soma;
    } catch (e) { aviso = 'A Meta não entregou os dados por modelo: ' + e.message; }

    return { moeda: conta.currency || 'BRL', categorias, temCusto, modelos, aviso };
  },

  async criar_modelo({ nome, categoria, texto, exemplos, cabecalho, rodape, botoes, variaveis, amostra, formato }) {
    const waba = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;
    if (!waba) throw new Error('WHATSAPP_BUSINESS_ACCOUNT_ID não configurado na Vercel');
    if (!/^mg_[a-z0-9_]{1,500}$/.test(nome || '')) throw new Error('Nome inválido');
    const curto = (t, n) => String(t || '').trim().slice(0, n);
    const corpo = { type: 'BODY', text: String(texto || '').trim() };
    if (!corpo.text) throw new Error('Escreva a mensagem');
    const porNome = Array.isArray(variaveis) && variaveis.length > 0; // {{nome}} em vez de {{1}}
    if ((exemplos || []).length) corpo.example = porNome
      ? { body_text_named_params: variaveis.map((n, i) => ({ param_name: String(n), example: String(exemplos[i]) })) }
      : { body_text: [exemplos.map(String)] };
    const components = [];
    if (formato === 'IMAGE' || formato === 'DOCUMENT') components.push({ type: 'HEADER', format: formato, example: { header_handle: [await amostraNaMeta(amostra)] } });
    else if (curto(cabecalho, 60)) components.push({ type: 'HEADER', format: 'TEXT', text: curto(cabecalho, 60) });
    components.push(corpo);
    if (curto(rodape, 60)) components.push({ type: 'FOOTER', text: curto(rodape, 60) });
    const buttons = (botoes || []).slice(0, 4).map(b => b.tipo === 'URL'
      ? { type: 'URL', text: curto(b.texto, 25), url: String(b.url || '').trim() }
      : b.tipo === 'PHONE_NUMBER' ? { type: 'PHONE_NUMBER', text: curto(b.texto, 25), phone_number: '+' + W.normalizarTelefone(b.url) }
      : { type: 'QUICK_REPLY', text: curto(b.texto, 25) });
    if (buttons.length) components.push({ type: 'BUTTONS', buttons });
    await W.graph(`${waba}/message_templates`, { name: nome, language: 'pt_BR', category: categoria === 'MARKETING' ? 'MARKETING' : 'UTILITY', components,
      ...(porNome ? { parameter_format: 'NAMED' } : {}) });
    return { ok: true };
  },

  async salvar_contato({ membro_id, telefone, grupos, nome_escala }) {
    if (!membro_id) throw new Error('membro inválido');
    const bruto = String(telefone || '').trim();
    const tel = bruto ? W.normalizarTelefone(bruto) : null;
    if (bruto && !tel) throw new Error('Telefone inválido. Use DDD + número, ex.: 85 99999-9999');
    const linha = {
      membro_id: String(membro_id), telefone: tel, atualizado_em: new Date().toISOString()
    };
    // o que não vier da tela é mantido como está no banco (listas e nome na planilha)
    if (grupos) linha.grupos = [...new Set(grupos.map(g => String(g).trim()).filter(Boolean))];
    if (nome_escala !== undefined) linha.nome_escala = String(nome_escala || '').trim() || null;
    await W.db('whatsapp_contatos?on_conflict=membro_id', { method: 'POST', body: linha, prefer: 'resolution=merge-duplicates,return=minimal' });
    return { contato: linha };
  },

  // cria (sem "antigo"), renomeia e/ou troca os contatos (sem "ids", mantém os atuais)
  async lista_salvar({ antigo, nome, ids }) {
    nome = String(nome || '').replace(/,/g, '').trim().slice(0, 40);
    if (!nome) throw new Error('Dê um nome à lista');
    if (semAcento(nome) === 'todas') throw new Error('"Todas" é a lista padrão. Escolha outro nome');
    const contatos = await lerGrupos();
    const nomes = nomesDasListas(contatos);
    if (antigo && !nomes.includes(antigo)) throw new Error('Essa lista não existe mais');
    if (nomes.some(n => n !== antigo && semAcento(n) === semAcento(nome))) throw new Error('Já existe uma lista com esse nome');

    const marcados = Array.isArray(ids)
      ? new Set(ids.map(String))
      : new Set(contatos.filter(c => (c.grupos || []).includes(antigo)).map(c => c.membro_id));
    // quem está inativo não aparece no editor: não perde a lista por isso
    if (antigo && Array.isArray(ids)) {
      const ativos = new Set((await W.dbTudo('membros?select=id&ativo=eq.true&pendente=not.is.true&order=id')).map(m => String(m.id)));
      contatos.filter(c => (c.grupos || []).includes(antigo) && !ativos.has(c.membro_id)).forEach(c => marcados.add(c.membro_id));
    }
    marcados.add(LISTAS);
    const porId = new Map(contatos.map(c => [c.membro_id, c.grupos || []]));
    const mudou = [];
    for (const id of new Set([...porId.keys(), ...marcados])) {
      const atuais = porId.get(id) || [];
      const novos = atuais.filter(g => g !== antigo && g !== nome);
      if (marcados.has(id)) novos.push(nome);
      if ([...atuais].sort().join() !== [...novos].sort().join()) mudou.push({ membro_id: id, grupos: novos });
    }
    await gravarGrupos(mudou);
    if (antigo && antigo !== nome) {
      // o histórico e os agendamentos acompanham o novo nome
      for (const c of await comunicacoesDa(antigo))
        await W.db(`whatsapp_comunicacoes?id=eq.${c.id}`, { method: 'PATCH', body: { filtro: { ...c.filtro, grupo: nome } }, prefer: 'return=minimal' });
    }
    return { nome };
  },

  // apaga só a lista: contatos, telefones e conversas continuam
  async lista_apagar({ nome }) {
    if ((await agendadasDa(nome)).length) throw new Error('Há campanha agendada para esta lista. Cancele o agendamento antes de apagar.');
    const contatos = await lerGrupos();
    await gravarGrupos(contatos.filter(c => (c.grupos || []).includes(nome))
      .map(c => ({ membro_id: c.membro_id, grupos: c.grupos.filter(g => g !== nome) })));
    return { ok: true };
  },

  // o que já foi enviado para a lista de transmissão
  async lista_historico({ nome }) {
    const lista = (await comunicacoesDa(nome)).sort((a, b) => new Date(a.agendada_para) - new Date(b.agendada_para)).slice(-50);
    const ids = lista.map(c => c.id);
    const dest = ids.length
      ? await W.dbTudo(`whatsapp_destinatarios?select=comunicacao_id,status&comunicacao_id=in.(${ids.join(',')})&order=id`) : [];
    return { envios: lista.map(c => {
      const d = dest.filter(x => x.comunicacao_id === c.id);
      return {
        id: c.id, quando: c.enviada_em || c.agendada_para, status: c.status, texto: corpoEnviado(c, '{{nome}}'), modelo: partesDoModelo(c, '{{nome}}'), anexos: c.anexos || [],
        total: d.length, enviadas: d.filter(x => ['enviada', 'entregue', 'lida'].includes(x.status)).length
      };
    }) };
  },

  async previa({ filtro }) {
    const d = await W.resolverDestinatarios(filtro);
    return { destinatarios: d.map(x => ({ membro_id: x.membro_id, nome: x.nome, tem_telefone: !!x.telefone, optout: x.optout, janela: W.janelaAberta(x.ultima_msg_em) })) };
  },

  async teste({ telefone, modelo, anexos, contexto, mensagem }) {
    const tel = W.normalizarTelefone(telefone);
    if (!tel) throw new Error('Telefone inválido');
    const com = { modelo, anexos: anexos || [], contexto: contexto || {} };
    const vars = W.variaveisDe(com, 'Teste');
    const conteudo = modelo ? W.montarModelo(com, vars) : W.texto(W.preencher(mensagem || 'Teste do WhatsApp — Música Geral', vars));
    return { message_id: await W.enviarMensagem(tel, conteudo) };
  },

  async criar(b, quem) {
    if (!TIPOS.includes(b.tipo)) throw new Error('Tipo inválido');
    if (!String(b.titulo || '').trim()) throw new Error('Dê um título');
    const modo = b.modo === 'texto' ? 'texto' : 'modelo';
    if (modo === 'modelo' && !(b.modelo && b.modelo.nome && b.modelo.idioma)) throw new Error('Escolha um modelo aprovado');
    if (modo === 'texto' && !String(b.mensagem || '').trim()) throw new Error('Escreva a mensagem');
    const quando = b.agendar_para ? new Date(b.agendar_para) : new Date();
    if (isNaN(quando)) throw new Error('Data/hora inválida');
    if (b.agendar_para && quando < new Date()) throw new Error('O horário agendado já passou');
    const lembrete = b.lembrete_em ? new Date(b.lembrete_em) : null;
    if (lembrete && (isNaN(lembrete) || lembrete <= quando)) throw new Error('O lembrete precisa ser depois do envio');

    const anexos = (b.anexos || []).map(a => ({ tipo: ['image', 'audio'].includes(a.tipo) ? a.tipo : 'document', url: String(a.url), nome: String(a.nome || 'arquivo') }))
      .filter(a => a.url.startsWith(`${W.SUPABASE_URL}/storage/v1/object/public/whatsapp/`));
    const nova = {
      tipo: b.tipo, titulo: String(b.titulo).trim().slice(0, 120), modo,
      mensagem: b.mensagem || null, modelo: modo === 'modelo' ? b.modelo : null,
      contexto: b.contexto || {}, anexos, filtro: b.filtro,
      agendada_para: quando.toISOString(), status: 'agendada', criado_por: quem.id
    };
    // valida antes de gravar: há destinatários e o modelo fecha
    // no agendado, a janela só é conferida na hora do envio
    const alvo = await W.resolverDestinatarios(b.agendar_para ? { ...nova.filtro, janela: undefined } : nova.filtro);
    if (!alvo.length) throw new Error('Nenhum destinatário para esse filtro');
    if (modo === 'modelo') W.montarModelo(nova, W.variaveisDe(nova, alvo[0].nome));

    const [com] = await W.db('whatsapp_comunicacoes', { method: 'POST', body: nova, prefer: 'return=representation' });

    if (lembrete) {
      const f = ['disponibilidade', 'lembrete'].includes(b.tipo)
        ? { tipo: 'pendentes', mes_ref: nova.contexto.mes_ref }
        : { tipo: 'sem_resposta', comunicacao_id: com.id };
      await W.db('whatsapp_comunicacoes', { method: 'POST', prefer: 'return=minimal', body: {
        ...nova, tipo: 'lembrete', titulo: ('Lembrete — ' + nova.titulo).slice(0, 120), filtro: f, agendada_para: lembrete.toISOString()
      } });
    }

    if (b.agendar_para) return { id: com.id, agendada: true };
    return { id: com.id, ...(await W.processar(com, Date.now() + 40000)) };
  },

  async detalhes({ id }) {
    if (!UUID.test(id || '')) throw new Error('id inválido');
    const d = await W.dbTudo(`whatsapp_destinatarios?select=*&comunicacao_id=eq.${id}&order=nome`);
    const [c] = await W.db(`whatsapp_comunicacoes?select=filtro,status&id=eq.${id}`);
    // ainda não saiu: mostra quem receberia se fosse agora
    let previstos = null;
    if (!d.length && c && c.status === 'agendada') {
      try { previstos = (await W.resolverDestinatarios(c.filtro)).map(x => ({ nome: x.nome, telefone: x.telefone, status: 'previsto' })); }
      catch (e) { previstos = []; }
    }
    return { destinatarios: previstos || d };
  },

  // lista da esquerda: uma conversa por pessoa com telefone
  async conversas() {
    const [membros, contatos, recebidas, linhas, fora, coms, diretas] = await Promise.all([
      W.dbTudo('membros?select=id,nome&ativo=eq.true&pendente=not.is.true&order=nome'),
      W.dbTudo('whatsapp_contatos?select=membro_id,telefone,ultima_msg_em,grupos&order=membro_id'),
      W.dbTudo('whatsapp_recebidas?select=*&order=wa_message_id'),
      // só as colunas usadas; cada comunicação vem uma vez, e não repetida em cada destinatário
      W.dbTudo('whatsapp_destinatarios?select=comunicacao_id,membro_id,status,message_id,enviado_em,tentado_em,respondido_em,erro&status=in.(enviada,entregue,lida,falhou)&order=id'),
      deFora(),
      W.dbTudo('whatsapp_comunicacoes?select=*&order=id'),
      W.dbTudo('whatsapp_mensagens?select=*&order=wa_message_id')
    ]);
    // separa uma vez por pessoa e por telefone, em vez de percorrer tudo a cada conversa
    const agrupar = (lista, chave) => lista.reduce((m, x) => { const k = chave(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); return m; }, new Map());
    const comPorId = new Map(coms.map(c => [c.id, c]));
    // pedidos que o Nicó passou para a coordenação nos últimos 7 dias
    const pedidos = await W.db(`whatsapp_logs?select=telefone,criado_em&intencao=eq.COORDENACAO&criado_em=gte.${new Date(Date.now() - 7 * 86400000).toISOString()}&order=criado_em.asc&limit=500`).catch(() => []);
    const pediuEm = new Map(pedidos.map(p => [W.chaveTelefone(p.telefone), p.criado_em]));
    linhas.forEach(d => { d.com = comPorId.get(d.comunicacao_id); });
    const porMembro = agrupar(linhas, d => d.membro_id);
    const recebidasDe = agrupar(recebidas, r => W.chaveTelefone(r.telefone));
    const diretasDe = agrupar(diretas, r => W.chaveTelefone(r.telefone));
    // número sem cadastro some da lista quando a pessoa passa a ter cadastro
    const cadastrados = new Set(contatos.filter(c => c.telefone && !c.membro_id.startsWith('num:')).map(c => W.chaveTelefone(c.telefone)));
    const conversas = contatos.filter(c => c.telefone && !(c.membro_id.startsWith('num:') && cadastrados.has(W.chaveTelefone(c.telefone)))).map(c => {
      const m = c.membro_id.startsWith('num:') ? { nome: `Sem cadastro +${c.telefone}` }
        : membros.concat(fora).find(x => String(x.id) === c.membro_id);
      if (!m) return null;
      const enviadas = porMembro.get(c.membro_id) || [], chave = W.chaveTelefone(c.telefone);
      const msgs = mensagensDe(c, m.nome, recebidasDe.get(chave) || [], enviadas, diretasDe.get(chave) || [], []);
      if (!msgs.length) return null; // só aparece quem já tem conversa
      const u = msgs[msgs.length - 1];
      // resposta a um disparo (até 48h depois dele); conversa comum e com o assistente não sinaliza
      const aviso = enviadas.filter(d => d.respondido_em && !(d.com && d.com.contexto && d.com.contexto.chat) &&
        new Date(d.respondido_em) - new Date(d.enviado_em) < 48 * 3600 * 1000).map(d => d.respondido_em).sort().pop() || null;
      const pedido = pediuEm.get(chave), pediu = !!pedido && (!aviso || new Date(pedido) >= new Date(aviso) - 60000);
      return { aviso: pediu ? pedido : aviso, pediu, membro_id: c.membro_id, nome: m.nome, ultima: u ? u.texto.slice(0, 90) : '', quando: u ? u.quando : null, minha: u ? u.minha : false, status: (u && u.status) || '', listas: c.grupos || [] };
    }).filter(Boolean).sort((a, b) => new Date(b.quando || 0) - new Date(a.quando || 0) || a.nome.localeCompare(b.nome));
    const porId = new Map(contatos.map(c => [c.membro_id, c]));
    return {
      conversas,
      listas: nomesDasListas(contatos),
      membros: membros.map(m => {
        const c = porId.get(String(m.id)) || {};
        return { id: String(m.id), nome: m.nome, telefone: !!c.telefone, janela: W.janelaAberta(c.ultima_msg_em), listas: c.grupos || [] };
      })
    };
  },

  // baixa o áudio recebido (a Meta só entrega com o token, por isso passa pelo servidor)
  async midia({ id }) {
    if (!/^\d+$/.test(String(id || ''))) throw new Error('id inválido');
    const info = await W.graph(String(id));
    const r = await fetch(info.url, { headers: { Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}` } });
    if (!r.ok) throw new Error('Áudio não disponível');
    const dados = Buffer.from(await r.arrayBuffer());
    if (dados.length > 3 * 1024 * 1024) throw new Error('Áudio grande demais');
    return { tipo: String(info.mime_type || 'audio/ogg').split(';')[0], dados: dados.toString('base64') };
  },

  async nico({ membro_id, ativo }) {
    const contatos = await W.dbTudo('whatsapp_contatos?select=membro_id,telefone,ultima_msg_em&order=membro_id');
    const eu = contatos.find(c => c.membro_id === String(membro_id || ''));
    if (!eu || !eu.telefone) throw new Error('Contato sem telefone');
    if (ativo !== true && !W.janelaAberta(eu.ultima_msg_em)) throw new Error('A janela de 24h desta conversa está fechada, então o Nicó continua ligado.');
    // vale para o telefone: pessoas que dividem o número ficam iguais
    const ids = contatos.filter(c => c.telefone && W.chaveTelefone(c.telefone) === W.chaveTelefone(eu.telefone)).map(c => c.membro_id);
    try {
      await W.db(`whatsapp_contatos?membro_id=in.(${ids.map(encodeURIComponent).join(',')})`,
        { method: 'PATCH', body: { nico_off: ativo !== true }, prefer: 'return=minimal' });
    } catch (e) {
      throw new Error('Não consegui salvar. Rode o arquivo supabase-whatsapp-nico.sql no Supabase. (' + e.message + ')');
    }
    return { nico: ativo === true };
  },

  async conversa({ membro_id }) {
    const id = encodeURIComponent(String(membro_id || ''));
    const texto = String(membro_id || '');
    // contato e nome ao mesmo tempo
    const [[c], nomes] = await Promise.all([
      W.db(`whatsapp_contatos?select=membro_id,telefone,ultima_msg_em,optout&membro_id=eq.${id}`),
      texto.startsWith('num:') ? null : W.db(`${texto.startsWith('ext:') ? 'coral_pessoas' : 'membros'}?select=nome&id=eq.${id}`)
    ]);
    const m = nomes ? nomes[0] : { nome: `Sem cadastro +${c && c.telefone}` };
    if (!c || !c.telefone || !m) throw new Error('Contato sem telefone');
    // busca no banco só o que é deste telefone (os 8 últimos dígitos valem com e sem o 9º dígito)
    const fim = String(c.telefone).replace(/\D/g, '').slice(-8);
    const [recebidas, enviadas, diretas, reacoes] = await Promise.all([
      W.dbTudo(`whatsapp_recebidas?select=*&telefone=like.*${fim}&order=wa_message_id`),
      W.dbTudo(`whatsapp_destinatarios?select=*,com:whatsapp_comunicacoes(*)&membro_id=eq.${id}&status=in.(enviada,entregue,lida,falhou)&order=id`),
      W.dbTudo(`whatsapp_mensagens?select=*&telefone=like.*${fim}&order=wa_message_id`),
      W.dbTudo('whatsapp_reacoes?select=*&order=wa_message_id,de')
    ]);
    return { mensagens: mensagensDe(c, m.nome, recebidas, enviadas, diretas, reacoes).slice(-200), janela: W.janelaAberta(c.ultima_msg_em), optout: !!c.optout, nico: !(await W.nicoDesligado([texto])) };
  },

  async responder({ membro_id, texto, responde_a }) {
    const c = await contatoAberto(membro_id);
    const msg = String(texto || '').trim().slice(0, 4096);
    if (!msg) throw new Error('Escreva a mensagem');
    const conteudo = W.texto(msg);
    if (responde_a) conteudo.context = { message_id: String(responde_a) };
    const id = await W.enviarMensagem(c.telefone, conteudo);
    await W.db('whatsapp_mensagens', { method: 'POST', prefer: 'return=minimal', body: { wa_message_id: id, telefone: c.telefone, texto: msg, responde_a: responde_a || null } });
    return { ok: true };
  },

  async dispo_ver({ membro_id }) {
    const { mb, comps, ...d } = await A.disponibilidadeDe(String(membro_id || ''), true);
    const [c] = await W.db(`whatsapp_contatos?select=ultima_msg_em,optout&membro_id=eq.${encodeURIComponent(String(membro_id))}`);
    return { ...d, janela: !!c && !c.optout && W.janelaAberta(c.ultima_msg_em) };
  },

  async dispo_salvar({ membro_id, mes, pode, motivo, avisar }) {
    const r = await A.registrarPelaCoordenacao(String(membro_id || ''), mes, Array.isArray(pode) ? pode : [], motivo);
    const [c] = await W.db(`whatsapp_contatos?select=telefone&membro_id=eq.${encodeURIComponent(String(membro_id))}`);
    // encerra o envio que ficou pela metade no Nicó
    if (c && c.telefone) await A.apagarSessao(c.telefone).catch(e => console.error('sessão:', e.message));
    let aviso = null;
    if (avisar) {
      try { await ACOES.responder({ membro_id, texto: `✅ Disponibilidade de ${r.mes_nome} registrada. Obrigado, ${r.nome.split(/\s+/)[0]}!` }); }
      catch (e) { aviso = 'Disponibilidade salva, mas a mensagem não foi enviada: ' + e.message; }
    }
    return { ok: true, aviso };
  },

  async reagir({ membro_id, id, emoji }) {
    const c = await contatoAberto(membro_id);
    const e = String(emoji || '').slice(0, 8);
    await W.enviarMensagem(c.telefone, { type: 'reaction', reaction: { message_id: String(id), emoji: e } });
    if (e) await W.db('whatsapp_reacoes?on_conflict=wa_message_id,de', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: { wa_message_id: id, de: 'eu', emoji: e } });
    else await W.db(`whatsapp_reacoes?wa_message_id=eq.${encodeURIComponent(id)}&de=eq.eu`, { method: 'DELETE' });
    return { ok: true };
  },

  async apagar({ id }) {
    if (!UUID.test(id || '')) throw new Error('id inválido');
    // os destinatários saem junto (on delete cascade); o que está saindo agora não pode ser apagado
    const r = await W.db(`whatsapp_comunicacoes?id=eq.${id}&status=neq.processando`, { method: 'DELETE', prefer: 'return=representation' });
    if (!r.length) throw new Error('Esse disparo está sendo enviado. Tente de novo em instantes.');
    // lembrete agendado que dependia dele não tem mais para quem ir
    await W.db(`whatsapp_comunicacoes?status=eq.agendada&filtro->>comunicacao_id=eq.${id}`, { method: 'PATCH', body: { status: 'cancelada' }, prefer: 'return=minimal' });
    return { ok: true };
  },

  async cancelar({ id }) {
    if (!UUID.test(id || '')) throw new Error('id inválido');
    const r = await W.db(`whatsapp_comunicacoes?id=eq.${id}&status=eq.agendada`,
      { method: 'PATCH', body: { status: 'cancelada' }, prefer: 'return=representation' });
    if (!r.length) throw new Error('Só dá para cancelar o que ainda está agendado');
    return { ok: true };
  }
};

// Aviso das datas ao cadastrar os compromissos do mês (modelo mg_datas → lista MEMBROS ATIVOS).
// Sem "confirmar" só confere e conta; com "confirmar" envia. Sai uma vez por mês.
const MODELO_DATAS = 'mg_datas', LISTA_DATAS = 'MEMBROS ATIVOS';
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
// Com "novos" (compromissos incluídos depois) usa o modelo mg_novo_compromisso, sem limite por mês.
ACOES.aviso_datas = async ({ mes_ref, confirmar, novos }, quem) => {
  const lista = (Array.isArray(novos) ? novos : []).map(n => String(n).trim()).filter(Boolean).join('; ').slice(0, 600);
  const nomeModelo = lista ? 'mg_novo_compromisso' : MODELO_DATAS;
  const nao = (motivo) => ({ pode: false, motivo });
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes_ref || '')) throw new Error('Mês inválido');
  if (mes_ref !== await W.mesAtivo()) return nao('Esse não é o mês mais recente.');
  const mes = MESES[Number(mes_ref.slice(5)) - 1];
  const antes = await W.db(`whatsapp_comunicacoes?select=id&contexto->>auto_mes=eq.${mes_ref}&status=in.(agendada,processando,enviada)&limit=1`);
  if (!lista && antes.length) return nao(`O aviso de ${mes} já foi enviado.`);
  const mod = (await ACOES.modelos_todos()).modelos.find(m => m.name === nomeModelo);
  if (!mod) return nao(`Não achei o modelo ${nomeModelo} na Meta.`);
  if (mod.status !== 'APPROVED') return nao(`O modelo ${nomeModelo} ainda não foi aprovado pela Meta.`);
  if (mod.category !== 'UTILITY') return nao(`O modelo ${nomeModelo} está como Marketing (pago).`);
  const grupo = nomesDasListas(await lerGrupos()).find(n => semAcento(n) === semAcento(LISTA_DATAS));
  if (!grupo) return nao(`Não achei a lista ${LISTA_DATAS}.`);
  const filtro = { tipo: 'grupo', grupo };
  const alvo = await W.resolverDestinatarios(filtro);
  const total = alvo.filter(a => a.telefone && !a.optout).length;
  if (!total) return nao('Ninguém da lista tem telefone.');
  if (!confirmar) return { pode: true, total, mes };
  const url = `${W.APP_URL}/identificacao.html`;
  const r = await ACOES.criar({
    tipo: 'disponibilidade', titulo: lista ? `Novo compromisso — ${mes}` : `Datas de ${mes}`, modo: 'modelo', filtro,
    modelo: { nome: mod.name, idioma: mod.language, componentes: mod.components,
      parametros: { 1: '{{nome}}', 2: '{{mes}}', 3: lista || url, compromisso: lista, nome: '{{nome}}', mes: '{{mes}}', link: url } },
    contexto: lista ? { mes, mes_ref } : { mes, mes_ref, auto_mes: mes_ref }
  }, quem);
  return { pode: true, total, mes, ...r };
};

module.exports = async (req, res) => {
  if (req.method !== 'POST') return W.responder(res, 405, { erro: 'método não permitido' });
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  b = b || {};
  try {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return W.responder(res, 500, { erro: 'SUPABASE_SERVICE_ROLE_KEY não configurada' });
    const quem = await admin(req);
    if (quem.erro) return W.responder(res, quem.status, { erro: quem.erro });
    if (!Object.prototype.hasOwnProperty.call(ACOES, b.acao)) return W.responder(res, 400, { erro: 'ação desconhecida' });
    return W.responder(res, 200, await ACOES[b.acao](b, quem));
  } catch (e) {
    return W.responder(res, 400, { erro: e.message });
  }
};
