// Webhook oficial da Meta: verificação, mensagens recebidas e status de entrega.
// URL: https://SEU-APP/api/whatsapp-webhook   (campo assinado: "messages")
import crypto from 'node:crypto';
import W from './_whatsapp.js';
import A from './_assistente.js';

const resposta = (texto, status = 200) => new Response(texto, { status, headers: { 'Content-Type': 'text/plain' } });

export async function GET(request) {
  const q = new URL(request.url, 'http://x').searchParams;
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && q.get('hub.mode') === 'subscribe' && q.get('hub.verify_token') === token) return resposta(q.get('hub.challenge') || '');
  return resposta('proibido', 403);
}

export async function POST(request) {
  const segredo = process.env.WHATSAPP_APP_SECRET;
  if (!segredo) return resposta('WHATSAPP_APP_SECRET não configurado', 500);
  const bruto = Buffer.from(await request.arrayBuffer());
  const esperado = 'sha256=' + crypto.createHmac('sha256', segredo).update(bruto).digest('hex');
  const veio = request.headers.get('x-hub-signature-256') || '';
  if (veio.length !== esperado.length || !crypto.timingSafeEqual(Buffer.from(veio), Buffer.from(esperado))) {
    return resposta('assinatura inválida', 401);
  }
  try {
    const corpo = JSON.parse(bruto.toString('utf8'));
    for (const entrada of corpo.entry || []) {
      for (const mud of entrada.changes || []) {
        const v = mud.value || {};
        if (v.metadata && process.env.WHATSAPP_PHONE_NUMBER_ID && v.metadata.phone_number_id !== process.env.WHATSAPP_PHONE_NUMBER_ID) continue;
        for (const s of v.statuses || []) await status(s);
        for (const m of v.messages || []) await recebida(m);
      }
    }
    return resposta('ok');
  } catch (e) {
    console.error('webhook whatsapp:', e.message);
    return resposta('erro', 500); // a Meta tenta de novo
  }
}

async function status(s) {
  // nunca "volta" o status (os avisos podem chegar fora de ordem)
  const regras = {
    delivered: ['entregue', 'enviando,enviada'],
    read: ['lida', 'enviando,enviada,entregue'],
    failed: ['falhou', 'enviando,enviada']
  };
  const r = regras[s.status];
  if (!r || !s.id) return;
  const body = { status: r[0] };
  if (s.status === 'failed') {
    const e = (s.errors || [])[0] || {};
    body.erro = `Meta ${e.code || ''}: ${(e.error_data && e.error_data.details) || e.title || 'falha na entrega'}`.slice(0, 400);
  }
  await W.db(`whatsapp_mensagens?wa_message_id=eq.${encodeURIComponent(s.id)}&status=in.(${r[1]})`, { method: 'PATCH', body: { status: r[0] } });
  await W.db(`whatsapp_destinatarios?message_id=eq.${encodeURIComponent(s.id)}&status=in.(${r[1]})`, { method: 'PATCH', body });
}

const simples = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

const SIM = ['tenho disponibilidade', 'sim tenho disponibilidade', 'posso em todas', 'posso em todas as datas', 'sim posso em todas', 'sim posso em todas as datas'];
const NAO = ['nao posso', 'nao posso em nenhuma', 'nao posso em nenhuma data', 'nao tenho disponibilidade'];
const SIM_CURTO = ['sim', 'posso', 'sim posso', 'tenho'];
const NAO_CURTO = ['nao', 'nao tenho'];

// "cheguei", "já cheguei", "já estou aqui"... mas não "ainda não cheguei" ou "quando cheguei"
const chegou = (t) => t.length <= 40 && (
  (/\bcheguei\b/.test(t) && !/\b(nao|nem|ainda|quase|quando|se|assim que|depois)\b/.test(t)) ||
  /^(sim )?(ja )?(estou|to|tou) (aqui|no local)$/.test(t));

// perguntas sobre escala e repertório (sem IA: só palavras-chave).
// Recados como "não posso estar na escala" ficam para uma pessoa responder.
const pergunta = (t) => {
  if (t.length > 90 || /\b(nao|imprevisto|trocar?|substitu\w*|falt\w*|cancel\w*)\b/.test(t)) return null;
  if (/\b(repertorios?|musicas?|louvores|cifras?)\b/.test(t)) return 'repertorio';
  if (/\bescala\b/.test(t) || /\b(quando|que dia|qual dia)\b.*\b(sirvo|servir|servindo|toco|tocar|canto|cantar)\b/.test(t) ||
    /\b(sirvo|estou servindo|vou servir|toco|canto) quando\b/.test(t)) return 'escala';
  return null;
};

// notificação dos administradores, só nos aparelhos que ativaram no app do WhatsApp
async function avisarAdmins(titulo, corpo) {
  try {
    const admins = await W.db('usuarios?select=id&papel=eq.admin');
    if (!admins.length) return;
    const aparelhos = await W.db(`push_tokens?select=id&app=eq.whatsapp&usuario_id=in.(${admins.map(a => a.id).join(',')})`);
    if (!aparelhos.length) return;
    const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const r = await fetch(`${W.SUPABASE_URL}/functions/v1/send-push`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', apikey: chave, Authorization: `Bearer ${chave}` },
      body: JSON.stringify({ titulo, corpo, apenas_tokens: aparelhos.map(a => a.id) }), signal: AbortSignal.timeout(8000)
    });
    if (!r.ok) throw new Error(`send-push ${r.status}`);
  } catch (e) { console.error('notificação:', e.message); }
}

async function recebida(m) {
  // reação: guarda (ou apaga, se a pessoa tirou) e não responde nada
  if (m.type === 'reaction' && m.reaction) {
    const alvo = m.reaction.message_id;
    if (!m.reaction.emoji) return W.db(`whatsapp_reacoes?wa_message_id=eq.${encodeURIComponent(alvo)}&de=eq.ela`, { method: 'DELETE' });
    return W.db('whatsapp_reacoes?on_conflict=wa_message_id,de', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: { wa_message_id: alvo, de: 'ela', emoji: m.reaction.emoji } });
  }
  const conteudo = (m.text && m.text.body) || (m.button && m.button.text) ||
    (m.interactive && ((m.interactive.button_reply && m.interactive.button_reply.title) ||
      (m.interactive.list_reply && m.interactive.list_reply.title))) || `[${m.type}]`;

  // a Meta pode repetir a entrega: processa cada mensagem uma vez
  const nova = await W.db('whatsapp_recebidas?on_conflict=wa_message_id', {
    method: 'POST', prefer: 'resolution=ignore-duplicates,return=representation',
    body: { wa_message_id: m.id, telefone: m.from, texto: conteudo.slice(0, 1000),
      responde_a: (m.context && m.context.id) || null, midia: ['image', 'audio', 'video', 'document', 'sticker'].includes(m.type) ? m[m.type] : null }
  });
  if (!nova.length) return;
  try { await interpretar(m, conteudo); }
  catch (e) {
    await W.db(`whatsapp_recebidas?wa_message_id=eq.${encodeURIComponent(m.id)}`, { method: 'DELETE' }).catch(() => {});
    throw e;
  }
}

const BOAS_VINDAS = 'Oi! Aqui é o Nicó, do Música Geral Fortaleza. Ainda não encontrei seu número no nosso cadastro. ' +
  'Me diga seu nome, que a coordenação vai ver sua mensagem.';

const ESPERE = 'Já chamei a coordenação, tá? Aguarde um pouquinho que alguém vai te responder. 🙏';
const ESPERE_MIN = 10;   // intervalo mínimo entre um "aguarde" e outro
// agradecimento, "ok" ou só emoji não é insistência
const SEM_PEDIDO = /^(|sticker|ok|okay|certo|ta|ta bom|ta certo|blz|beleza|valeu|amem|aguardo|vou aguardar|(ok |ta bom )?(muito )?obrigad[oa])$/;

// a pessoa insistiu depois que o Nicó chamou a coordenação: pede para aguardar
async function pedirParaEsperar(tel, enviar) {
  const fone = encodeURIComponent(tel);
  const [chamado] = await W.db(`whatsapp_logs?select=criado_em&telefone=eq.${fone}&intencao=eq.COORDENACAO&order=criado_em.desc&limit=1`);
  if (!chamado) return;   // desligado pelo botão, sem chamado: silêncio
  const desde = encodeURIComponent(chamado.criado_em);
  const [depois, disparos] = await Promise.all([
    W.db(`whatsapp_mensagens?select=texto,criado_em&telefone=eq.${fone}&criado_em=gt.${desde}&order=criado_em.desc&limit=50`),
    W.db(`whatsapp_destinatarios?select=id&telefone=eq.${fone}&enviado_em=gt.${desde}&limit=1`)
  ]);
  // a equipe já escreveu para a pessoa: o Nicó não se mete
  if (disparos.length || depois.some(x => x.texto !== ESPERE)) return;
  if (depois.some(x => Date.now() - new Date(x.criado_em) < ESPERE_MIN * 60000)) return;
  await enviar(ESPERE);
}

async function avisarEspera(tel, id, conteudo) {
  let nome = `+${tel}`;
  if (!id.includes(':')) {
    const [mb] = await W.db(`membros?select=nome&id=eq.${encodeURIComponent(id)}`);
    if (mb) nome = mb.nome;
  }
  await avisarAdmins(`${nome} mandou mensagem`, String(conteudo).slice(0, 140));
}

const PROCURE = 'Oi! Aqui é o Nicó. Sobre esse assunto, procure a coordenação, por favor.';

// número sem cadastro: aparece nas Conversas, avisa a coordenação e responde no máximo 1x a cada 7 dias
async function desconhecido(m, conteudo) {
  const id = `num:${W.chaveTelefone(m.from)}`;
  const desligado = await W.nicoDesligado([id]);   // antes de atualizar a janela
  const [antes] = await W.db(`whatsapp_contatos?select=ultima_msg_em,optout&membro_id=eq.${encodeURIComponent(id)}`);
  const t = simples(conteudo);
  const parou = t === 'parar' || t === 'sair';
  await W.db('whatsapp_contatos?on_conflict=membro_id', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal',
    body: { membro_id: id, telefone: m.from, ultima_msg_em: new Date().toISOString(), optout: parou || (t !== 'voltar' && !!(antes && antes.optout)) } });
  await avisarAdmins('Número não cadastrado', `+${m.from}: ${conteudo.slice(0, 90)}`);
  if (parou || (antes && antes.optout && t !== 'voltar')) return;
  const desde = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  const enviadas = await W.db(`whatsapp_mensagens?select=texto&telefone=eq.${encodeURIComponent(m.from)}&criado_em=gte.${desde}`);
  if (enviadas.some(x => x.texto === BOAS_VINDAS) || desligado) return;
  try {
    const wa = await W.enviarMensagem(m.from, W.texto(BOAS_VINDAS));
    await W.db('whatsapp_mensagens', { method: 'POST', prefer: 'return=minimal', body: { wa_message_id: wa, telefone: m.from, texto: BOAS_VINDAS } });
  } catch (e) { console.error('resposta:', e.message); }
}

async function interpretar(m, conteudo) {
  const chave = W.chaveTelefone(m.from);
  const todos = await W.dbTudo('whatsapp_contatos?select=membro_id,telefone&telefone=not.is.null&order=membro_id');
  const meus = todos.filter(c => W.chaveTelefone(c.telefone) === chave).map(c => c.membro_id)
    .filter(id => !id.startsWith('num:'));
  if (!meus.length) return desconhecido(m, conteudo);
  const lista = meus.map(encodeURIComponent).join(',');
  const fora = meus.every(id => id.startsWith('ext:')); // só do coral, sem ministério
  // áudio vira texto e segue o mesmo caminho de uma mensagem escrita
  let porAudio = false, semTexto = false;
  if (m.type === 'audio') {
    const ouvido = A.liberado(m.from) ? await A.transcrever(m.audio) : null;
    if (ouvido) { conteudo = ouvido; porAudio = true; } else semTexto = true;
  }
  const t = simples(conteudo);
  const patch = (body) => W.db(`whatsapp_contatos?membro_id=in.(${lista})`, { method: 'PATCH', body });
  const enviar = (msg) => W.enviarMensagem(m.from, W.texto(msg))
    .then(id => W.db('whatsapp_mensagens', { method: 'POST', prefer: 'return=minimal', body: { wa_message_id: id, telefone: m.from, texto: msg } }))
    .catch(e => console.error('resposta:', e.message));
  // Nicó desligado nesta conversa: silêncio. Só responde a quem toca num botão (e ao envio de datas que o botão abrir)
  const ativo = !(await W.nicoDesligado(meus));
  const toque = m.type === 'button' || m.type === 'interactive';
  const responde = ativo || toque || await A.emColeta(m.from);
  const falar = (msg) => responde ? enviar(msg) : undefined;
  const auto = (msg) => ativo || m.type === 'button' ? falar(msg) : undefined;

  // quem é só do coral e escreve fora de uma consulta: orienta, no máximo 1x por dia
  const orientar = async () => {
    const desde = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const enviadas = await W.db(`whatsapp_mensagens?select=texto&telefone=eq.${encodeURIComponent(m.from)}&criado_em=gte.${desde}`);
    if (!enviadas.some(x => x.texto === PROCURE)) await auto(PROCURE);
  };

  await patch({ ultima_msg_em: new Date().toISOString() });
  if (t === 'parar' || t === 'sair') {
    await patch({ optout: true });
    return enviar('Certo, você não receberá mais mensagens. Para voltar, responda VOLTAR.');
  }
  if (t === 'voltar') { await patch({ optout: false }); return enviar('Pronto, você voltará a receber as mensagens.'); }
  // desligado: toda mensagem notifica a coordenação; insistência por escrito ou áudio recebe o "aguarde"
  if (!ativo) {
    await avisarEspera(m.from, meus[0], conteudo);
    if (!responde && !SEM_PEDIDO.test(t)) await pedirParaEsperar(m.from, enviar);
  }
  // áudio que não deu para transcrever nunca é gravado como resposta ou motivo
  if (semTexto) {
    if (fora) return orientar();
    return (ativo && A.liberado(m.from)) || await A.emColeta(m.from) ? falar('Não consegui ouvir este áudio. Pode escrever, por favor?') : undefined;
  }
  // resposta ao convite do coral: trata antes do assistente, para não virar disponibilidade do mês
  const citada = m.context && m.context.id;
  const pode = SIM.includes(t) || (!!citada && SIM_CURTO.includes(t));
  const naoPode = NAO.includes(t) || (!!citada && NAO_CURTO.includes(t));
  if (pode || naoPode) {
    const desde = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
    const [c] = await W.db(`whatsapp_destinatarios?select=*,com:whatsapp_comunicacoes(contexto)&membro_id=in.(${lista})&` +
      (citada ? `message_id=eq.${encodeURIComponent(citada)}` : `enviado_em=gte.${desde}&order=enviado_em.desc&limit=1`));
    if (c && c.com && c.com.contexto && c.com.contexto.coral) {
      const marca = pode ? 'Tem disponibilidade' : 'Não pode';
      if (c.resposta === marca) return;
      await W.db(`whatsapp_destinatarios?id=eq.${c.id}`, { method: 'PATCH', body: { resposta: marca, respondido_em: new Date().toISOString() } });
      await avisarAdmins('Resposta do coral', `${c.nome || 'Alguém'}: ${marca}`);
      return falar('OK');
    }
  }

  // consultas e disponibilidade pela conversa (ligado pela variável ASSISTENTE_NUMEROS)
  if (!fora && responde && await A.atender({ m, conteudo, meus, porAudio, pausado: !ativo, avisar: avisarAdmins })) return;

  // o pedido do link é respondido sempre, mesmo sem disparo recente
  if (!fora && (t === 'enviar disponibilidade' || t === 'enviar datas' || t === 'informar datas' || t === 'atualizar datas' || t === 'responder' || t === 'ver datas')) {
    return auto(`Informe suas datas pelo aplicativo: ${W.APP_URL.replace(/\/$/, '')}/identificacao.html`);
  }

  // conversa aberta: o Nicó lê o contexto antes de responder (false = segue como antes)
  const conversar = async (disparo) => ativo && !fora && A.liberado(m.from)
    ? A.conversar({ m, conteudo, meus, porAudio, disparo, avisar: avisarAdmins }) : false;

  const escrita = (m.type === 'text' || porAudio) && ativo && A.liberado(m.from) && !!process.env.ANTHROPIC_API_KEY;
  const assunto = fora || escrita ? null : pergunta(t);
  if (assunto) {
    const base = W.APP_URL.replace(/\/$/, '');
    return auto(assunto === 'escala' ? `Veja a escala aqui: ${base}/escala.html` : `Veja os repertórios aqui: ${base}/repertorios.html`);
  }

  // a que comunicação a pessoa está respondendo?
  let dest = [];
  if (m.context && m.context.id) {
    dest = await W.db(`whatsapp_destinatarios?select=*,com:whatsapp_comunicacoes(*)&message_id=eq.${encodeURIComponent(m.context.id)}&membro_id=in.(${lista})`);
  }
  if (!dest.length) {
    const desde = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
    dest = await W.db(`whatsapp_destinatarios?select=*,com:whatsapp_comunicacoes(*)&membro_id=in.(${lista})&enviado_em=gte.${desde}&order=enviado_em.desc&limit=1`);
  }
  const d = dest[0];
  if (!d || !d.com) return fora ? orientar() : conversar();
  const com = d.com;
  const doCoral = !!(com.contexto && com.contexto.coral);
  if (fora && !doCoral) return orientar();
  // recado depois de já ter respondido não apaga a resposta do coral
  if (doCoral && ['Tem disponibilidade', 'Não pode'].includes(d.resposta)) return fora ? orientar() : conversar(d);
  const app = (com.contexto && com.contexto.link_app) || W.APP_URL;
  const anotar = async (r) => {
    await W.db(`whatsapp_destinatarios?id=eq.${d.id}`,
      { method: 'PATCH', body: { resposta: r.slice(0, 500), respondido_em: new Date().toISOString() } });
    // avisa só sobre disparos recentes, no máximo uma vez a cada 10 min por pessoa
    if (!ativo || (com.contexto && com.contexto.chat) || Date.now() - new Date(d.enviado_em) > 48 * 3600 * 1000 ||
      (d.respondido_em && Date.now() - new Date(d.respondido_em) < 10 * 60000)) return;
    // com o Nicó conversando, confirmação não notifica: ele avisa só quando há um pedido
    if (process.env.ANTHROPIC_API_KEY && ativo && !fora && A.liberado(m.from) &&
      (m.type === 'text' || porAudio || /^(confirmado|ver datas)$/.test(t))) return;
    await avisarAdmins('Resposta a um disparo', `${d.nome || 'Alguém'}: ${conteudo.slice(0, 90)}`);
  };

  if (t === 'abrir aplicativo') return falar(app);

  // aviso de chegada a um envio das últimas 24h: anota e confirma uma vez só
  if (chegou(t) && Date.now() - new Date(d.enviado_em).getTime() < 24 * 3600 * 1000) {
    if (d.resposta === 'Chegou') return;
    await anotar('Chegou');
    return falar('OK');
  }

  const ehDisp = com.tipo === 'disponibilidade' || (com.tipo === 'lembrete' && com.filtro && com.filtro.tipo === 'pendentes');
  if (!ehDisp) {
    const evento = com.tipo === 'evento' || (com.tipo === 'lembrete' && com.filtro && com.filtro.tipo === 'sem_resposta');
    // consulta de disponibilidade (coral, evento...): marca a resposta e confirma com OK
    const consulta = evento || /coral/i.test((com.modelo && com.modelo.nome) || '');
    const pode = SIM.includes(t) || (consulta && SIM_CURTO.includes(t));
    const naoPode = NAO.includes(t) || (consulta && NAO_CURTO.includes(t));
    if ((pode || naoPode) && !(com.contexto && com.contexto.chat)) {
      const marca = pode ? 'Tem disponibilidade' : 'Não pode';
      if (d.resposta === marca) return;
      await anotar(marca);
      return falar('OK');
    }
    await anotar(conteudo);
    if (await conversar(d)) return;
    if (!evento) return; // escala e outros: só guarda a resposta
    return auto('Recebemos sua mensagem. Para confirmar, responda TENHO DISPONIBILIDADE ou NÃO POSSO.');
  }

  // desligado: texto solto não grava datas, só fica anotado para a coordenação
  if (!responde) return anotar(conteudo);

  const link = `${app.replace(/\/$/, '')}/identificacao.html`;
  if (meus.length > 1) {
    if (await conversar(d)) return;
    return auto(`Há mais de uma pessoa com este número. Informe a disponibilidade pelo aplicativo: ${link}`);
  }

  const [cfg] = await W.db('configuracoes?select=respostas_ativas&id=eq.2');
  const mesRef = com.contexto && com.contexto.mes_ref;
  if ((cfg && cfg.respostas_ativas === false) || !mesRef || mesRef !== await W.mesAtivo()) {
    if (await conversar(d)) return;
    return auto('O período de envio desta disponibilidade está encerrado. Fale com a coordenação.');
  }
  const [mb] = await W.db(`membros?select=nome,ministerio,tipo,instrumento&id=eq.${encodeURIComponent(d.membro_id)}`);
  if (!mb) return;
  if (t === 'responder por aqui' || t === 'responder pelo whatsapp') {
    return falar('Responda TENHO DISPONIBILIDADE se pode em TODAS as datas do mês, ou NÃO POSSO se não pode. ' + `Para escolher datas, use o aplicativo: ${link}`);
  }

  // Música Geral marca o que NÃO pode; Geral Eventos marca o que PODE.
  const musica = String(mb.ministerio || '').includes('Música');
  const tudo = musica && SIM.includes(t);
  const nada = !musica && (NAO.includes(t) || NAO_CURTO.includes(t));
  // confere primeiro: quem já respondeu (pelo app, por exemplo) não recebe cobrança
  const ja = await W.db(`disponibilidades?select=id&mes_ref=eq.${mesRef}&nome_pessoa=eq.${encodeURIComponent(mb.nome)}&limit=1`);
  if (ja.length) {
    await anotar(conteudo);
    // "ok", "obrigado" etc. não precisam de resposta
    if (!tudo && !nada && !A.JA_RESPONDI.test(t)) return conversar(d);
    return auto(`Sua disponibilidade deste mês já está registrada. Obrigado! Para alterar, use o aplicativo: ${link}`);
  }
  if (A.JA_RESPONDI.test(t)) {
    await anotar(conteudo);
    return auto(`Ainda não encontrei a sua disponibilidade deste mês. Confira no aplicativo se ficou salva: ${link}`);
  }
  if (!tudo && !nada) {
    await anotar(conteudo);
    if (await conversar(d)) return;
    const dica = musica ? 'Se pode em TODAS as datas, responda: TENHO DISPONIBILIDADE.' : 'Se não pode em nenhuma data, responda: NÃO POSSO.';
    return auto(`Para marcar as datas certas, use o aplicativo: ${link}\n\n${dica}`);
  }

  await W.db('disponibilidades', { method: 'POST', prefer: 'return=minimal', body: {
    nome_pessoa: mb.nome, ministerio: mb.ministerio, tipo: mb.tipo || '', instrumento: mb.instrumento || '', mes_ref: mesRef,
    ...(tudo ? { evento: '__TODAS_DATAS__', turno: '__TODAS__', todas_datas: true }
             : { evento: '__NENHUMA_DATA__', turno: '__NENHUMA__', nenhuma_data: true })
  } });
  await anotar(tudo ? 'Pode em todas as datas' : 'Não pode em nenhuma data');
  return falar(tudo ? 'Registrado: você pode em todas as datas. Obrigado! 🎵' : 'Registrado: você não pode em nenhuma data deste mês.');
}
