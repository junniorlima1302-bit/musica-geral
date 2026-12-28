// Ações de administração de usuários (somente admin).
// POST /api/usuarios  { acao: 'excluir' | 'redefinir_senha', id }
// Header: Authorization: Bearer <access_token da sessão do admin>
// Usa SUPABASE_SERVICE_ROLE_KEY (variável da Vercel; nunca vai para o front-end).
const crypto = require('crypto');
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://yasvanzqhvvpighfzttv.supabase.co';

function gerarSenha() {
  const letras = 'abcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  for (const b of crypto.randomBytes(10)) s += letras[b % letras.length];
  return s;
}

module.exports = async (req, res) => {
  const enviar = (status, obj) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(obj));
  };
  if (req.method !== 'POST') return enviar(405, { erro: 'método não permitido' });

  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!chave) return enviar(500, { erro: 'SUPABASE_SERVICE_ROLE_KEY não configurada' });

  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return enviar(401, { erro: 'sem sessão' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};

  try {
    // 1) quem está chamando?
    const ru = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: chave, Authorization: `Bearer ${token}` } });
    if (!ru.ok) return enviar(401, { erro: 'sessão inválida' });
    const eu = await ru.json();

    // 2) precisa ser admin
    const rp = await fetch(`${SUPABASE_URL}/rest/v1/usuarios?select=papel&id=eq.${encodeURIComponent(eu.id)}`, {
      headers: { apikey: chave, Authorization: `Bearer ${chave}` }
    });
    const perfis = await rp.json();
    if (!perfis[0] || perfis[0].papel !== 'admin') return enviar(403, { erro: 'acesso restrito' });

    // 3) alvo válido e diferente de quem chama
    const alvo = String(body.id || '');
    if (!/^[0-9a-f-]{36}$/i.test(alvo)) return enviar(400, { erro: 'usuário inválido' });
    if (alvo === eu.id) return enviar(400, { erro: 'você não pode fazer isso na sua própria conta' });

    const admin = { apikey: chave, Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' };

    if (body.acao === 'excluir') {
      // Primeiro o perfil, depois o login (se o login falhar, pode repetir: é idempotente)
      const rd = await fetch(`${SUPABASE_URL}/rest/v1/usuarios?id=eq.${alvo}`, {
        method: 'DELETE', headers: { ...admin, Prefer: 'return=minimal' }
      });
      if (!rd.ok) return enviar(502, { erro: 'falha ao remover o perfil' });
      const ra = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${alvo}`, { method: 'DELETE', headers: admin });
      if (!ra.ok && ra.status !== 404) return enviar(502, { erro: 'perfil removido, mas o login não foi apagado (status ' + ra.status + ')' });
      return enviar(200, { ok: true });
    }

    if (body.acao === 'redefinir_senha') {
      const senha = gerarSenha();
      const rs = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${alvo}`, {
        method: 'PUT', headers: admin, body: JSON.stringify({ password: senha })
      });
      if (!rs.ok) return enviar(502, { erro: 'falha ao redefinir a senha (status ' + rs.status + ')' });
      return enviar(200, { ok: true, senha });
    }

    return enviar(400, { erro: 'ação desconhecida' });
  } catch (e) {
    return enviar(500, { erro: e && e.message });
  }
};
