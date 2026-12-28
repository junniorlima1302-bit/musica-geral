-- =====================================================================
-- AVISO DE TAREFAS NO DIA DO VENCIMENTO
-- Liga cada aparelho com notificação ativa ao usuário da coordenação,
-- para que o aviso chegue ao responsável pela tarefa.
-- Rode UMA vez: Supabase → SQL Editor → New query → cole tudo → Run
-- =====================================================================

alter table public.push_tokens add column if not exists usuario_id uuid;
create index if not exists push_tokens_usuario_idx on public.push_tokens (usuario_id);
