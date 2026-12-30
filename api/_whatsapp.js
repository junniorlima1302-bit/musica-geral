// Funções compartilhadas do WhatsApp (arquivos com "_" não viram rota na Vercel).
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://yasvanzqhvvpighfzttv.supabase.co';
const APP_URL = (process.env.APP_URL || 'https://musica-geral.vercel.app').replace(/\/$/, '');

/* ---------- Supabase (service_role, só no servidor) ---------- */
async function db(caminho, { method = 'GET', body, prefer } = {}) {
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!chave) throw new Error('SUPABASE_SERVICE_ROLE_KEY não configurada');
  const headers = { apikey: chave, Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' };
  if (prefer) headers.Prefer = prefer;
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${caminho}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const txt = await r.text();
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${txt.slice(0, 300)}`);
  return txt ? JSON.parse(txt) : null;
}

// Supabase devolve no máximo 1000 linhas por consulta
async function dbTudo(caminho) {
  let tudo = [];
  for (let de = 0; ; de += 1000) {
    const sep = caminho.includes('?') ? '&' : '?';
    const parte = await db(`${caminho}${sep}limit=1000&offset=${de}`);
    tudo = tudo.concat(parte);
    if (parte.length < 1000) return tudo;
  }
}

// Nicó desligado nesta conversa? (botão na tela). Religa sozinho quando a janela de 24h fecha.
// Chame ANTES de atualizar ultima_msg_em. Sem a coluna no banco, fica ligado.
async function nicoDesligado(ids) {
  try {
    const lista = ids.map(encodeURIComponent).join(',');
    const r = await db(`whatsapp_contatos?select=membro_id,ultima_msg_em&nico_off=is.true&membro_id=in.(${lista})`);
    if (!r.length) return false;
    if (r.some(c => janelaAberta(c.ultima_msg_em))) return true;
    await db(`whatsapp_contatos?membro_id=in.(${lista})`, { method: 'PATCH', body: { nico_off: false }, prefer: 'return=minimal' });
    return false;
  } catch (e) { console.error('nicó:', e.message); return false; }
}

// desliga sozinho quando o Nicó passa a conversa para a coordenação (mesma chave do botão na tela)
async function desligarNico(ids) {
  try {
    const lista = ids.map(encodeURIComponent).join(',');
    await db(`whatsapp_contatos?membro_id=in.(${lista})`, { method: 'PATCH', body: { nico_off: true }, prefer: 'return=minimal' });
  } catch (e) { console.error('nicó:', e.message); }
}

/* ---------- Telefones ---------- */
function normalizarTelefone(v) {
  let d = String(v || '').replace(/\D/g, '').replace(/^0+/, '');
  if (d.length === 10 || d.length === 11) d = '55' + d;
  return d.length >= 12 && d.length <= 15 ? d : null;
}
// No Brasil a Meta às vezes devolve o número sem o 9º dígito
function chaveTelefone(v) {
  const d = String(v || '').replace(/\D/g, '');
  return d.startsWith('55') && d.length >= 12 ? d.slice(0, 4) + d.slice(-8) : d;
}

/* ---------- Cloud API oficial da Meta ---------- */
const versao = () => process.env.WHATSAPP_API_VERSION || 'v27.0';

async function graph(caminho, body) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  if (!token) throw new Error('WHATSAPP_ACCESS_TOKEN não configurado na Vercel');
  const r = await fetch(`https://graph.facebook.com/${versao()}/${caminho}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = j.error || {};
    throw new Error(`Meta ${e.code || r.status}: ${(e.error_data && e.error_data.details) || e.message || 'erro desconhecido'}`);
  }
  return j;
}

async function enviarMensagem(para, conteudo) {
  const id = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!id) throw new Error('WHATSAPP_PHONE_NUMBER_ID não configurado na Vercel');
  const j = await graph(`${id}/messages`, { messaging_product: 'whatsapp', to: para, ...conteudo });
  return j.messages && j.messages[0] && j.messages[0].id;
}
const texto = (corpo) => ({ type: 'text', text: { body: corpo.slice(0, 4096), preview_url: true } });

/* ---------- Variáveis da mensagem ---------- */
function preencher(t, vars) {
  return String(t || '').replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (m, k) => {
    const v = vars[k.toLowerCase()];
    return v === undefined || v === null ? m : String(v);
  });
}

function variaveisDe(com, nome) {
  const c = com.contexto || {};
  const anexo = (com.anexos || [])[0];
  return {
    nome: String(nome || '').trim().split(/\s+/)[0] || '',
    nome_completo: nome || '',
    data: c.data || '', horario: c.horario || '', servico: c.servico || '', mes: c.mes || '',
    link_app: c.link_app || APP_URL,
    link_escala: c.link_escala || '', link_repertorio: c.link_repertorio || '',
    link_anexo: anexo ? anexo.url : ''
  };
}

const lerVariaveis = (t) => [...String(t || '').matchAll(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi)].map(m => m[1])
  .filter((v, i, a) => a.indexOf(v) === i);

// Monta a mensagem de modelo (template) aprovado na Meta
function montarModelo(com, vars) {
  const m = com.modelo;
  const components = [];
  // parâmetro da Meta não aceita quebra de linha, tab nem 4+ espaços
  const limpo = (s) => String(s).replace(/[\r\n\t]+/g, ' ').replace(/ {4,}/g, '   ').trim();
  // variáveis numeradas vão na ordem do número ({{1}}, {{2}}...), não na ordem em que aparecem no texto
  const emOrdem = (chaves) => chaves.every(k => /^\d+$/.test(k)) ? [...chaves].sort((x, y) => x - y) : chaves;
  const parametros = (chaves, valores) => emOrdem(chaves).map(k => {
    const bruto = valores[k] !== undefined ? valores[k] : '{{' + k + '}}';
    const v = limpo(preencher(bruto, vars));
    if (!v || /\{\{.*\}\}/.test(v)) throw new Error(`Variável {{${k}}} do modelo ficou sem valor`);
    return /^\d+$/.test(k) ? { type: 'text', text: v } : { type: 'text', parameter_name: k, text: v };
  });

  for (const c of m.componentes || []) {
    if (c.type === 'HEADER') {
      if (c.format === 'IMAGE' || c.format === 'DOCUMENT') {
        const tipo = c.format === 'IMAGE' ? 'image' : 'document';
        const a = (com.anexos || []).find(x => x.tipo === tipo);
        if (!a) throw new Error(`Este modelo exige ${tipo === 'image' ? 'uma imagem' : 'um PDF'} em anexo`);
        const midia = { link: a.url };
        if (tipo === 'document') midia.filename = a.nome;
        components.push({ type: 'header', parameters: [{ type: tipo, [tipo]: midia }] });
      } else if (c.format === 'TEXT') {
        const k = lerVariaveis(c.text);
        if (k.length) components.push({ type: 'header', parameters: parametros(k, m.parametros || {}) });
      }
    }
    if (c.type === 'BODY') {
      const k = lerVariaveis(c.text);
      if (k.length) components.push({ type: 'body', parameters: parametros(k, m.parametros || {}) });
    }
    if (c.type === 'BUTTONS') {
      (c.buttons || []).forEach((b, i) => {
        if (b.type === 'URL' && /\{\{/.test(b.url || '')) {
          const v = limpo(preencher(m.sufixo_url || '', vars));
          if (!v) throw new Error('O botão de link do modelo precisa do complemento do endereço');
          components.push({ type: 'button', sub_type: 'url', index: String(i), parameters: [{ type: 'text', text: v }] });
        }
      });
    }
  }
  return { type: 'template', template: { name: m.nome, language: { code: m.idioma }, components } };
}

/* ---------- Disponibilidade ---------- */
async function mesAtivo() {
  const r = await db('compromissos?select=mes_ref&mes_ref=not.is.null&order=mes_ref.desc&limit=1');
  return r[0] ? r[0].mes_ref : null;
}

// Quem NÃO respondeu = membro ativo e aprovado sem nenhuma linha em "disponibilidades" no mês
async function pendentesDoMes(mesRef) {
  if (!/^\d{4}-\d{2}$/.test(mesRef || '')) throw new Error('Mês de referência inválido');
  const [membros, resp] = await Promise.all([
    dbTudo('membros?select=id,nome,ministerio&ativo=eq.true&pendente=not.is.true&order=nome'),
    dbTudo(`disponibilidades?select=nome_pessoa&mes_ref=eq.${mesRef}&order=id`)
  ]);
  const n = (s) => String(s || '').trim().toLowerCase();
  const responderam = new Set(resp.map(r => n(r.nome_pessoa)));
  return membros.filter(m => !responderam.has(n(m.nome)));
}

/* ---------- Destinatários ---------- */
async function resolverDestinatarios(filtro) {
  const f = filtro || {};
  const contatos = await dbTudo('whatsapp_contatos?select=*&order=membro_id');
  const porId = new Map(contatos.map(c => [c.membro_id, c]));
  let membros;
  if (f.tipo === 'pendentes') {
    membros = await pendentesDoMes(f.mes_ref);
    if (f.ministerio) membros = membros.filter(m => m.ministerio === f.ministerio);
  } else {
    const todos = await dbTudo('membros?select=id,nome,ministerio&ativo=eq.true&pendente=not.is.true&order=nome');
    if (f.tipo === 'pessoas') {
      const ids = new Set((f.ids || []).map(String));
      membros = todos.filter(m => ids.has(String(m.id)));
    } else if (f.tipo === 'ministerio') {
      membros = todos.filter(m => m.ministerio === f.ministerio);
    } else if (f.tipo === 'grupo') {
      membros = todos.filter(m => ((porId.get(String(m.id)) || {}).grupos || []).includes(f.grupo));
    } else if (f.tipo === 'sem_resposta') {
      const d = await dbTudo(`whatsapp_destinatarios?select=membro_id&comunicacao_id=eq.${encodeURIComponent(f.comunicacao_id)}&resposta=is.null&status=in.(enviada,entregue,lida)&order=id`);
      const ids = new Set(d.map(x => x.membro_id));
      membros = todos.filter(m => ids.has(String(m.id)));
    } else throw new Error('Escolha os destinatários');
  }
  const alvo = membros.map(m => {
    const c = porId.get(String(m.id)) || {};
    return { membro_id: String(m.id), nome: m.nome, telefone: c.telefone || null, optout: !!c.optout, ultima_msg_em: c.ultima_msg_em || null };
  });
  // filtro por janela de 24h: vale o momento em que a função é chamada (no agendado, a hora do envio)
  if (f.janela !== 'aberta' && f.janela !== 'fechada') return alvo;
  return alvo.filter(a => janelaAberta(a.ultima_msg_em) === (f.janela === 'aberta'));
}

const janelaAberta = (d) => !!d && Date.now() - new Date(d).getTime() < 23.5 * 3600 * 1000;

/* ---------- Envio (usado pelo "Enviar agora" e pelo cron) ---------- */
async function enviarUm(com, d, ultimaMsg) {
  const vars = variaveisDe(com, d.nome);
  if (com.modo === 'modelo') return enviarMensagem(d.telefone, montarModelo(com, vars));

  if (!janelaAberta(ultimaMsg)) throw new Error('Fora da janela de 24h: use um modelo aprovado');
  // áudio gravado na tela: vai sozinho, sem a mensagem de texto junto
  const audio = com.contexto && com.contexto.so_audio && (com.anexos || []).find(a => a.tipo === 'audio');
  if (audio) return enviarMensagem(d.telefone, { type: 'audio', audio: { link: audio.url } });
  // economia: o texto vai como legenda do primeiro anexo, numa mensagem só
  const corpo = preencher(com.mensagem, vars);
  const anexos = com.anexos || [];
  const junto = anexos[0] && ['image', 'document'].includes(anexos[0].tipo) && corpo.length <= 1024 ? anexos[0] : null;
  const id = await enviarMensagem(d.telefone, junto
    ? { type: junto.tipo, [junto.tipo]: { link: junto.url, caption: corpo, ...(junto.tipo === 'document' ? { filename: junto.nome } : {}) } }
    : texto(corpo));
  for (const a of anexos) {
    if (a === junto) continue;
    const midia = { link: a.url };
    if (a.tipo === 'document') midia.filename = a.nome;
    try { await enviarMensagem(d.telefone, { type: a.tipo, [a.tipo]: midia }); }
    catch (e) { await db(`whatsapp_destinatarios?id=eq.${d.id}`, { method: 'PATCH', body: { erro: 'Texto enviado, anexo falhou: ' + e.message } }); }
  }
  return id;
}

async function processar(com, limiteMs) {
  const agora = () => new Date().toISOString();
  if (com.status === 'agendada') {
    const meu = await db(`whatsapp_comunicacoes?id=eq.${com.id}&status=eq.agendada`,
      { method: 'PATCH', body: { status: 'processando' }, prefer: 'return=representation' });
    if (!meu.length) return { pulada: true };
  }
  try {
    let fila = await dbTudo(`whatsapp_destinatarios?select=*&comunicacao_id=eq.${com.id}&order=id`);
    if (!fila.length) {
      const alvo = await resolverDestinatarios(com.filtro);
      if (alvo.length) {
        await db('whatsapp_destinatarios?on_conflict=comunicacao_id,membro_id', {
          method: 'POST', prefer: 'resolution=ignore-duplicates,return=minimal',
          body: alvo.map(a => ({
            comunicacao_id: com.id, membro_id: a.membro_id, nome: a.nome, telefone: a.telefone,
            status: a.optout ? 'optout' : a.telefone ? 'pendente' : 'sem_telefone'
          }))
        });
        fila = await dbTudo(`whatsapp_destinatarios?select=*&comunicacao_id=eq.${com.id}&order=id`);
      }
    }
    // travados há mais de 10 min: não reenviar (evita mensagem em dobro)
    const corte = new Date(Date.now() - 600000).toISOString();
    await db(`whatsapp_destinatarios?comunicacao_id=eq.${com.id}&status=eq.enviando&tentado_em=lt.${corte}`,
      { method: 'PATCH', body: { status: 'falhou', erro: 'Envio interrompido; confira no celular antes de reenviar' } });

    const contatos = com.modo === 'texto' ? await dbTudo('whatsapp_contatos?select=membro_id,ultima_msg_em&order=membro_id') : [];
    const ultima = new Map(contatos.map(c => [c.membro_id, c.ultima_msg_em]));
    const pendentes = fila.filter(d => d.status === 'pendente');

    for (let i = 0; i < pendentes.length && Date.now() < limiteMs; i += 5) {
      await Promise.all(pendentes.slice(i, i + 5).map(async d => {
        const meu = await db(`whatsapp_destinatarios?id=eq.${d.id}&status=eq.pendente`,
          { method: 'PATCH', body: { status: 'enviando', tentado_em: agora() }, prefer: 'return=representation' });
        if (!meu.length) return;
        let mudanca;
        try {
          const id = await enviarUm(com, d, ultima.get(d.membro_id));
          mudanca = { status: 'enviada', message_id: id, enviado_em: agora() };
        } catch (e) {
          mudanca = { status: 'falhou', erro: String(e.message).slice(0, 400) };
        }
        await db(`whatsapp_destinatarios?id=eq.${d.id}`, { method: 'PATCH', body: mudanca });
      }));
    }

    const fim = await dbTudo(`whatsapp_destinatarios?select=status&comunicacao_id=eq.${com.id}&order=id`);
    const resta = fim.filter(d => d.status === 'pendente' || d.status === 'enviando').length;
    if (resta) return { restam: resta };
    const ok = fim.filter(d => ['enviada', 'entregue', 'lida'].includes(d.status)).length;
    // "lembrete" sem ninguém pendente conta como concluído
    const status = ok || !fim.length ? 'enviada' : 'falhou';
    await db(`whatsapp_comunicacoes?id=eq.${com.id}`, { method: 'PATCH', body: {
      status, enviada_em: agora(), erro: !fim.length ? 'Ninguém a enviar' : ok ? null : 'Nenhuma mensagem saiu; veja o erro em cada pessoa'
    } });
    return { enviadas: ok, total: fim.length };
  } catch (e) {
    await db(`whatsapp_comunicacoes?id=eq.${com.id}`, { method: 'PATCH', body: { status: 'falhou', erro: String(e.message).slice(0, 400) } });
    throw e;
  }
}

function responder(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

module.exports = {
  SUPABASE_URL, APP_URL, nicoDesligado, desligarNico, db, dbTudo, graph, enviarMensagem, texto, preencher, variaveisDe, montarModelo,
  normalizarTelefone, chaveTelefone, mesAtivo, pendentesDoMes, resolverDestinatarios, processar, responder, janelaAberta
};
