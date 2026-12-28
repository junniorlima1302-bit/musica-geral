// Ações da tela Coral (entram em /api/whatsapp, já restrito a admin).
const crypto = require('crypto');
const W = require('./_whatsapp');
const UUID = /^[0-9a-f-]{36}$/i;
const VOZES = ['', 'Soprano', 'Contralto', 'Tenor', 'Baixo'];
const MARCAS = ['Tem disponibilidade', 'Não pode'];

const dados = () => Promise.all([
  W.dbTudo('coral_pessoas?select=*&order=id'),
  W.dbTudo('whatsapp_contatos?select=membro_id,telefone,optout&order=membro_id'),
  W.dbTudo('membros?select=id,nome,ministerio&ativo=eq.true&pendente=not.is.true&order=nome')
]);

function pessoasDe(pessoas, contatos, membros) {
  const tel = new Map(contatos.map(c => [c.membro_id, c]));
  const mb = new Map(membros.map(m => [String(m.id), m]));
  return pessoas.map(p => {
    const c = tel.get(p.id) || {};
    const fora = p.id.startsWith('ext:');
    return { id: p.id, nome: (mb.get(p.id) || p).nome, voz: p.voz, fora, telefone: c.telefone || null, optout: !!c.optout };
  }).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

const enviosDe = (servicoId) => W.dbTudo(`whatsapp_comunicacoes?select=id&contexto->>coral=eq.${servicoId}&order=id`);
async function destinatariosDe(servicoId) {
  const coms = await enviosDe(servicoId);
  if (!coms.length) return [];
  return W.dbTudo(`whatsapp_destinatarios?select=*&comunicacao_id=in.(${coms.map(c => c.id).join(',')})&order=id`);
}
// vale o envio mais recente de cada pessoa; uma resposta já dada não se perde num reenvio
function porPessoa(dest) {
  const m = new Map();
  [...dest].sort((a, b) => String(a.tentado_em || '').localeCompare(String(b.tentado_em || ''))).forEach(d => {
    const antes = m.get(d.membro_id);
    m.set(d.membro_id, antes && antes.resposta && !d.resposta ? antes : d);
  });
  return m;
}
const situacao = (d) => !d ? 'nao_convidado'
  : d.resposta === 'Tem disponibilidade' ? 'pode'
  : d.resposta === 'Não pode' ? 'nao_pode'
  : ['falhou', 'sem_telefone', 'optout'].includes(d.status) ? 'falhou' : 'sem_resposta';

// acha o modelo do coral na Meta, aprovado ou não (assim a tela mostra em que pé está)
async function modeloCoral() {
  const waba = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;
  if (!waba) throw new Error('WHATSAPP_BUSINESS_ACCOUNT_ID não configurado na Vercel');
  const j = await W.graph(`${waba}/message_templates?fields=name,language,status,category,components&limit=200`);
  const corpo = (m) => ((m.components || []).find(c => c.type === 'BODY') || {}).text || '';
  const achados = (j.data || []).filter(m => /coral/i.test(m.name + ' ' + corpo(m)) &&
    ['{{1}}', '{{2}}', '{{3}}'].every(v => corpo(m).includes(v)) && !corpo(m).includes('{{4}}'));
  return achados.find(m => m.status === 'APPROVED' && m.category === 'UTILITY') || achados[0] || null;
}

module.exports = {
  async coral_estado() {
    const [[pessoas, contatos, membros], servicos, modelo] = await Promise.all([
      dados(),
      W.db('coral_servicos?select=*&order=data.desc'),
      modeloCoral().then(m => m && { nome: m.name, status: m.status, categoria: m.category }).catch(e => ({ erro: e.message }))
    ]);
    const tel = new Map(contatos.map(c => [c.membro_id, c.telefone]));
    return {
      pessoas: pessoasDe(pessoas, contatos, membros), servicos, modelo,
      membros: membros.map(m => ({ id: String(m.id), nome: m.nome, ministerio: m.ministerio, telefone: tel.get(String(m.id)) || null }))
    };
  },

  // membro_id = já é membro; sem ele, é de fora (só nome e telefone)
  async coral_pessoa_salvar({ id, membro_id, nome, telefone, voz }) {
    const [pessoas, contatos, membros] = await dados();
    const atual = id ? pessoas.find(p => p.id === String(id)) : null;
    if (id && !atual) throw new Error('Pessoa não encontrada');
    const tel = W.normalizarTelefone(telefone);
    if (!tel) throw new Error('Telefone inválido. Use DDD + número, ex.: 85 99999-9999');
    const chave = W.chaveTelefone(tel);
    const mesmo = contatos.filter(c => c.telefone && W.chaveTelefone(c.telefone) === chave).map(c => c.membro_id);
    let pid = atual ? atual.id : membro_id ? String(membro_id) : null;
    const repetida = pessoas.find(p => p.id !== pid && mesmo.includes(p.id));
    if (repetida) throw new Error(`Este telefone já está no coral: ${repetida.nome}`);
    // de fora com o telefone de um membro: entra como membro
    if (!pid) pid = membros.map(m => String(m.id)).find(x => mesmo.includes(x)) || 'ext:' + crypto.randomUUID();
    if (!atual && pessoas.some(p => p.id === pid)) throw new Error('Essa pessoa já está no coral');
    const membro = membros.find(m => String(m.id) === pid);
    const limpo = String(membro ? membro.nome : nome || '').trim().slice(0, 80);
    if (!limpo) throw new Error('Escreva o nome');
    await W.db('whatsapp_contatos?on_conflict=membro_id', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal',
      body: { membro_id: pid, telefone: tel, atualizado_em: new Date().toISOString() } });
    await W.db('coral_pessoas?on_conflict=id', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal',
      body: { id: pid, nome: limpo, voz: VOZES.includes(voz) ? voz : '' } });
    return { id: pid, membro: !!membro };
  },

  // tira do coral; o cadastro de membro continua como está
  async coral_pessoa_tirar({ id }) {
    const pid = encodeURIComponent(String(id || ''));
    await W.db(`coral_pessoas?id=eq.${pid}`, { method: 'DELETE' });
    if (String(id).startsWith('ext:')) await W.db(`whatsapp_contatos?membro_id=eq.${pid}`, { method: 'DELETE' });
    return { ok: true };
  },

  async coral_servico_criar({ nome, data }) {
    nome = String(nome || '').trim().slice(0, 80);
    if (!nome) throw new Error('Escreva o nome do serviço');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data || '')) throw new Error('Escolha a data');
    const [s] = await W.db('coral_servicos', { method: 'POST', prefer: 'return=representation', body: { nome, data } });
    return { servico: s };
  },

  async coral_servico({ id }) {
    if (!UUID.test(id || '')) throw new Error('id inválido');
    const [[pessoas, contatos, membros], dest] = await Promise.all([dados(), destinatariosDe(id)]);
    const ultimo = porPessoa(dest);
    return { pessoas: pessoasDe(pessoas, contatos, membros).map(p => {
      const d = ultimo.get(p.id);
      return { ...p, situacao: situacao(d), erro: (d && d.erro) || null,
        texto: d && d.resposta && !MARCAS.includes(d.resposta) ? d.resposta : null };
    }) };
  },

  // envia o convite a quem ainda não recebeu (ou cujo envio falhou)
  async coral_convidar({ id, ids }, quem) {
    if (!UUID.test(id || '')) throw new Error('id inválido');
    const [s] = await W.db(`coral_servicos?select=*&id=eq.${id}`);
    if (!s) throw new Error('Serviço não encontrado');
    const mod = await modeloCoral();
    if (!mod) throw new Error('Não achei o modelo do coral na Meta');
    if (mod.status !== 'APPROVED') throw new Error('O modelo do coral ainda não foi aprovado pela Meta');
    if (mod.category !== 'UTILITY') throw new Error('O modelo está como Marketing (pago). Nada foi enviado');
    const [[pessoas, contatos, membros], dest] = await Promise.all([dados(), destinatariosDe(id)]);
    const ultimo = porPessoa(dest);
    const pedidos = new Set((ids || []).map(String));
    const alvo = pessoasDe(pessoas, contatos, membros).filter(p => pedidos.has(p.id) && p.telefone && !p.optout &&
      ['nao_convidado', 'falhou'].includes(situacao(ultimo.get(p.id))));
    if (!alvo.length) throw new Error('Ninguém para convidar');

    const [a, m, d] = s.data.split('-');
    const nova = {
      tipo: 'evento', titulo: `Coral — ${s.nome}`.slice(0, 120), modo: 'modelo', mensagem: null,
      modelo: { nome: mod.name, idioma: mod.language, componentes: mod.components, parametros: { 1: '{{nome}}', 2: '{{servico}}', 3: '{{data}}' } },
      contexto: { coral: s.id, servico: s.nome, data: `${d}/${m}` }, anexos: [],
      filtro: { tipo: 'pessoas', ids: alvo.map(p => p.id) },
      agendada_para: new Date().toISOString(), status: 'processando', criado_por: quem.id
    };
    W.montarModelo(nova, W.variaveisDe(nova, alvo[0].nome));
    const [com] = await W.db('whatsapp_comunicacoes', { method: 'POST', body: nova, prefer: 'return=representation' });
    await W.db('whatsapp_destinatarios', { method: 'POST', prefer: 'return=minimal',
      body: alvo.map(p => ({ comunicacao_id: com.id, membro_id: p.id, nome: p.nome, telefone: p.telefone, status: 'pendente' })) });
    // o que não couber no tempo desta chamada o envio automático (cron) termina
    return W.processar(com, Date.now() + 40000);
  },

  // para quem respondeu por texto ou falou com você por fora
  async coral_marcar({ id, pessoa_id, resposta }) {
    if (!UUID.test(id || '')) throw new Error('id inválido');
    if (!MARCAS.includes(resposta)) throw new Error('Resposta inválida');
    const d = porPessoa(await destinatariosDe(id)).get(String(pessoa_id));
    if (!d) throw new Error('Convide a pessoa antes de marcar');
    await W.db(`whatsapp_destinatarios?id=eq.${d.id}`, { method: 'PATCH', body: { resposta, respondido_em: new Date().toISOString() } });
    return { ok: true };
  }
};