// Busca a planilha publicada do Google pelo servidor da Vercel e devolve
// só o HTML da tabela (sem scripts), para o app exibir com zoom próprio.
module.exports = async (req, res) => {
  const responder = (status, corpo, tipo) => {
    res.statusCode = status;
    res.setHeader('Content-Type', tipo || 'text/plain; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.end(corpo);
  };
  try {
    const bruto = (req.query && req.query.u) || '';
    let url;
    try { url = new URL(Array.isArray(bruto) ? bruto[0] : bruto); } catch (e) { url = null; }
    if (!url || url.protocol !== 'https:' || url.hostname !== 'docs.google.com' || !url.pathname.startsWith('/spreadsheets/')) {
      return responder(400, 'URL inválida');
    }
    const r = await fetch(url.href, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'pt-BR,pt;q=0.9'
      },
      redirect: 'follow'
    });
    let html = await r.text();
    if (!r.ok) return responder(502, 'Google respondeu ' + r.status);
    // remove scripts (o app não precisa deles) — deixa a resposta bem menor
    html = html.replace(/<script\b[\s\S]*?<\/script>/gi, '');
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return responder(200, html, 'text/html; charset=utf-8');
  } catch (e) {
    return responder(502, 'Erro ao buscar a planilha: ' + (e && e.message));
  }
};
