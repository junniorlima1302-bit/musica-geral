// Envia o que está agendado e vencido. Chamado a cada 5 min pelo Supabase (supabase-whatsapp-cron.sql).
const W = require('./_whatsapp');
const A = require('./_assistente');

module.exports = async (req, res) => {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || (req.headers.authorization || '') !== `Bearer ${segredo}`) return W.responder(res, 401, { erro: 'não autorizado' });
  try {
    const limite = Date.now() + 40000;
    const agora = new Date().toISOString();
    // atrasada mais de 24h (cron parado): não dispara de surpresa
    const velho = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    await W.db(`whatsapp_comunicacoes?status=eq.agendada&agendada_para=lt.${velho}`,
      { method: 'PATCH', body: { status: 'falhou', erro: 'Expirou: passou mais de 24h do horário sem ser processada' } });
    const fila = await W.db(`whatsapp_comunicacoes?select=*&status=in.(agendada,processando)&agendada_para=lte.${agora}&order=agendada_para&limit=10`);
    const lembretes = await A.lembrar().catch(e => { console.error('lembrete:', e.message); return 0; });
    const resultados = [];
    for (const com of fila) {
      if (Date.now() >= limite) break;
      try { resultados.push({ id: com.id, ...(await W.processar(com, limite)) }); }
      catch (e) { resultados.push({ id: com.id, erro: e.message }); }
    }
    return W.responder(res, 200, { resultados, lembretes });
  } catch (e) {
    return W.responder(res, 500, { erro: e.message });
  }
};