-- Assistente do WhatsApp — rode UMA vez no Supabase → SQL Editor.
-- Só cria tabelas novas; não altera nenhuma existente.

-- onde cada conversa parou (expira em 30 minutos)
create table if not exists public.whatsapp_sessoes (
  telefone      text primary key,
  estado        jsonb not null,
  atualizado_em timestamptz not null default now()
);

-- o que foi perguntado e respondido
create table if not exists public.whatsapp_logs (
  id        bigint generated always as identity primary key,
  telefone  text not null,
  membro_id text,
  mensagem  text,
  intencao  text,
  resposta  text,
  usou_ia   boolean not null default false,
  erro      text,
  criado_em timestamptz not null default now()
);
create index if not exists whatsapp_logs_data_idx on public.whatsapp_logs (criado_em desc);

-- sessões: só o servidor acessa. Logs: só admin lê.
alter table public.whatsapp_sessoes enable row level security;
alter table public.whatsapp_logs enable row level security;
drop policy if exists "admin le" on public.whatsapp_logs;
create policy "admin le" on public.whatsapp_logs for select to authenticated using (public.whatsapp_eh_admin());