// ── Google Drive: áudios (BACKINGS e material do coral) ──
// 1) Chave de API: Google Cloud Console → APIs e serviços → Credenciais → Criar credenciais → Chave de API.
//    - Ative a "Google Drive API" no projeto.
//    - Restrinja a chave: "Restrições de aplicativo" → Referenciadores HTTP (ex.: musica-geral.vercel.app/*)
//      e "Restrições de API" → somente Google Drive API.
// 2) As pastas e os arquivos precisam estar em "Qualquer pessoa com o link: Leitor".
const DRIVE_API_KEY = "AIzaSyCl5q-Iq0BTuUojzIvaZFjplpIOiMt8l4c";

// Pasta raiz do BACKINGS. Todas as subpastas dela aparecem automaticamente na tela Backings.
const BACKINGS_RAIZ = '1-WsK44u-if1og8LPhfDkX3nsmyHV7sOh';
