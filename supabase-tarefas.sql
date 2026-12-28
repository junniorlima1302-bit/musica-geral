-- =====================================================================
-- QUADRO DE TAREFAS DA COORDENAÇÃO
-- Rode este script UMA vez no Supabase:
--   Painel do Supabase → SQL Editor → New query → cole tudo → Run
-- =====================================================================

create table if not exists public.tarefas (
  id               uuid primary key default gen_random_uuid(),
  titulo           text not null,
  descricao        text,
  status           text not null default 'a_fazer'
                   check (status in ('a_fazer', 'fazendo', 'feito')),
  prioridade       text not null default 'normal'
                   check (prioridade in ('normal', 'alta')),
  prazo            date,
  responsavel_id   uuid,
  responsavel_nome text,
  criado_por_id    uuid,
  criado_por_nome  text,
  atualizado_por_nome text,
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now(),
  concluido_em     timestamptz
);

create index if not exists tarefas_status_idx on public.tarefas (status);

-- Segurança: só quem está logado na coordenação vê e mexe nas tarefas
alter table public.tarefas enable row level security;

drop policy if exists "coordenacao le tarefas"      on public.tarefas;
drop policy if exists "coordenacao cria tarefas"    on public.tarefas;
drop policy if exists "coordenacao edita tarefas"   on public.tarefas;
drop policy if exists "coordenacao exclui tarefas"  on public.tarefas;

create policy "coordenacao le tarefas"     on public.tarefas for select to authenticated using (true);
create policy "coordenacao cria tarefas"   on public.tarefas for insert to authenticated with check (true);
create policy "coordenacao edita tarefas"  on public.tarefas for update to authenticated using (true) with check (true);
create policy "coordenacao exclui tarefas" on public.tarefas for delete to authenticated using (true);

-- Atualização em tempo real (todos veem as mudanças na hora)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tarefas'
  ) then
    alter publication supabase_realtime add table public.tarefas;
  end if;
end $$;
