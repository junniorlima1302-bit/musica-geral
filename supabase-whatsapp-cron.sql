-- =====================================================================
-- AGENDAMENTO: chama o app a cada 5 minutos para enviar o que venceu.
-- (O cron da Vercel no plano gratuito só roda 1x por dia.)
-- ANTES DE RODAR: troque COLOQUE_AQUI_O_CRON_SECRET pelo mesmo valor da
-- variável CRON_SECRET da Vercel. Confira também o endereço do app.
-- =====================================================================
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'whatsapp-envios',
  '*/5 * * * *',
  $$
  select net.http_get(
    url := 'https://musica-geral.vercel.app/api/whatsapp-cron',
    headers := jsonb_build_object('Authorization', 'Bearer COLOQUE_AQUI_O_CRON_SECRET'),
    timeout_milliseconds := 60000
  );
  $$
);

-- Para conferir:  select * from cron.job_run_details order by start_time desc limit 5;
-- Para desligar:  select cron.unschedule('whatsapp-envios');
