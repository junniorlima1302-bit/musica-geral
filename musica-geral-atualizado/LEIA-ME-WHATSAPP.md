# Ativar o WhatsApp

1. **Supabase → SQL Editor:** rode `supabase-whatsapp.sql`.
2. **Vercel → Settings → Environment Variables** (Production):
   - `WHATSAPP_ACCESS_TOKEN` (token permanente de usuário do sistema)
   - `WHATSAPP_PHONE_NUMBER_ID`
   - `WHATSAPP_BUSINESS_ACCOUNT_ID`
   - `WHATSAPP_VERIFY_TOKEN` (você inventa; repete na Meta)
   - `WHATSAPP_APP_SECRET` (Meta → App → Configurações → Básico → Chave secreta)
   - `WHATSAPP_API_VERSION` (ex.: `v27.0`)
   - `CRON_SECRET` e `SUPABASE_SERVICE_ROLE_KEY` (já usadas pelo app)
   - `APP_URL` só se o endereço não for https://musica-geral.vercel.app
3. **Deploy:** `vercel --prod`.
4. **Meta → WhatsApp → Configuração → Webhook:** URL `https://musica-geral.vercel.app/api/whatsapp-webhook`,
   token = `WHATSAPP_VERIFY_TOKEN`, assine o campo **messages**.
5. **Meta:** crie os modelos de `MODELOS-WHATSAPP.md`.
6. **Supabase:** troque o segredo dentro de `supabase-whatsapp-cron.sql` e rode (liga o agendamento).
7. **App → WhatsApp → Contatos:** cadastre os telefones. Depois use a aba **Teste**.
