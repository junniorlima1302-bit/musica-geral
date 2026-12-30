// Cron diário (Vercel, 08:00 de Fortaleza): avisa os responsáveis pelas tarefas
// que vencem HOJE e ainda não foram concluídas.
// Variáveis de ambiente na Vercel:
//   CRON_SECRET               — a Vercel envia como "Authorization: Bearer <CRON_SECRET>"
//   SUPABASE_SERVICE_ROLE_KEY — chave service_role do Supabase (NUNCA colocar no front-end)
//   SUPABASE_URL (opcional)   — padrão: projeto atual
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://yasvanzqhvvpighfzttv.supabase.co';

module.exports = async (req, res) => {
  const enviar = (status, obj) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(obj));
  };

  const segredo = process.env.CRON_SECRET;
  if (!segredo || (req.headers.authorization || '') !== `Bearer ${segredo}`) {
    return enviar(401, { erro: 'não autorizado' });
  }
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!chave) return enviar(500, { erro: 'SUPABASE_SERVICE_ROLE_KEY não configurada' });

  const cabs = { apikey: chave, Authorization: `Bearer ${chave}` };

  try {
    // Data de hoje no fuso de Fortaleza (AAAA-MM-DD)
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date());

    const rt = await fetch(
      `${SUPABASE_URL}/rest/v1/tarefas?select=id,titulo,responsavel_id&prazo=eq.${hoje}&status=neq.feito&responsavel_id=not.is.null`,
      { headers: cabs }
    );
    if (!rt.ok) return enviar(502, { erro: 'falha ao ler tarefas', status: rt.status });
    const tarefas = await rt.json();
    if (!tarefas.length) return enviar(200, { data: hoje, tarefas: 0, enviados: 0 });

    // Agrupa as tarefas por responsável
    const porResponsavel = {};
    tarefas.forEach(t => { (porResponsavel[t.responsavel_id] = porResponsavel[t.responsavel_id] || []).push(t); });
    const ids = Object.keys(porResponsavel);

    // Aparelhos registrados de cada responsável
    const rp = await fetch(
      `${SUPABASE_URL}/rest/v1/push_tokens?select=*&usuario_id=in.(${ids.join(',')})`,
      { headers: cabs }
    );
    if (!rp.ok) return enviar(502, { erro: 'falha ao ler aparelhos', status: rp.status });
    const tokens = (await rp.json()).filter(t => t.app !== 'whatsapp'); // avisos gerais não vão para o app do WhatsApp

    const resultados = [];
    for (const uid of ids) {
      const lista = porResponsavel[uid];
      const aparelhos = tokens.filter(t => t.usuario_id === uid).map(t => t.id);
      if (!aparelhos.length) {
        resultados.push({ usuario: uid, situacao: 'sem_aparelho', tarefas: lista.length });
        continue;
      }
      const titulo = lista.length === 1 ? 'Tarefa vence hoje' : `${lista.length} tarefas vencem hoje`;
      const corpo = lista.length === 1
        ? lista[0].titulo
        : lista.map(t => t.titulo).join(' · ');

      const rs = await fetch(`${SUPABASE_URL}/functions/v1/send-push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: chave, Authorization: `Bearer ${chave}` },
        body: JSON.stringify({ titulo, corpo, apenas_tokens: aparelhos })
      });
      const corpoResp = await rs.json().catch(() => ({}));
      resultados.push({ usuario: uid, situacao: rs.ok ? 'enviado' : 'falhou', status: rs.status, retorno: corpoResp });
    }

    return enviar(200, { data: hoje, tarefas: tarefas.length, resultados });
  } catch (e) {
    return enviar(500, { erro: e && e.message });
  }
};
