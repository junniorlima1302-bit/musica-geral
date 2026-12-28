-- =====================================================================
-- WHATSAPP OFICIAL — Música Geral
-- Rode UMA vez: Supabase → SQL Editor → New query → cole tudo → Run
-- Não altera nenhuma tabela existente.
-- =====================================================================

-- Telefones ficam em tabela separada: "membros" é lida pela tela pública
-- de identificação, então telefone NÃO pode ir para lá.
create table if not exists public.whatsapp_contatos (
  membro_id     text primary key,
  telefone      text,
  grupos        text[] not null default '{}',
  nome_escala   text,                 -- como a pessoa aparece na planilha
  optout        boolean not null default false,
  ultima_msg_em timestamptz,          -- abre a janela de 24h do WhatsApp
  atualizado_em timestamptz not null default now()
);

create table if not exists public.whatsapp_comunicacoes (
  id            uuid primary key default gen_random_uuid(),
  tipo          text not null check (tipo in ('disponibilidade','lembrete','escala','escala_repertorio','evento','personalizada')),
  titulo        text not null,
  modo          text not null default 'modelo' check (modo in ('modelo','texto')),
  mensagem      text,                 -- texto livre, ou corpo do modelo (para histórico)
  modelo        jsonb,                -- {nome, idioma, componentes, parametros, sufixo_url}
  contexto      jsonb not null default '{}',  -- data, horario, servico, mes_ref, links
  anexos        jsonb not null default '[]',
  filtro        jsonb not null,       -- quem recebe
  agendada_para timestamptz not null default now(),
  status        text not null default 'agendada' check (status in ('agendada','processando','enviada','falhou','cancelada')),
  erro          text,
  criado_por    uuid,
  criado_em     timestamptz not null default now(),
  enviada_em    timestamptz
);
create index if not exists whatsapp_com_fila_idx on public.whatsapp_comunicacoes (status, agendada_para);

create table if not exists public.whatsapp_destinatarios (
  id             uuid primary key default gen_random_uuid(),
  comunicacao_id uuid not null references public.whatsapp_comunicacoes(id) on delete cascade,
  membro_id      text not null,
  nome           text,
  telefone       text,
  status         text not null default 'pendente'
                 check (status in ('pendente','enviando','enviada','entregue','lida','falhou','sem_telefone','optout')),
  message_id     text,
  enviado_em     timestamptz,
  tentado_em     timestamptz,
  erro           text,
  resposta       text,
  respondido_em  timestamptz,
  unique (comunicacao_id, membro_id)
);
create index if not exists whatsapp_dest_msg_idx on public.whatsapp_destinatarios (message_id);

create table if not exists public.whatsapp_recebidas (
  wa_message_id text primary key,
  telefone      text not null,
  texto         text,
  recebida_em   timestamptz not null default now()
);

-- Segurança: só ADMIN lê. Toda gravação passa pelo servidor (service_role).
create or replace function public.whatsapp_eh_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.usuarios where id = auth.uid() and papel = 'admin');
$$;

do $$
declare t text;
begin
  foreach t in array array['whatsapp_contatos','whatsapp_comunicacoes','whatsapp_destinatarios','whatsapp_recebidas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "admin le" on public.%I', t);
    execute format('create policy "admin le" on public.%I for select to authenticated using (public.whatsapp_eh_admin())', t);
  end loop;
end $$;

-- Anexos (imagem/PDF). O link é público (a Meta precisa baixar), com nome aleatório.
insert into storage.buckets (id, name, public) values ('whatsapp', 'whatsapp', true)
on conflict (id) do nothing;
drop policy if exists "admin envia anexo whatsapp" on storage.objects;
create policy "admin envia anexo whatsapp" on storage.objects for insert to authenticated
  with check (bucket_id = 'whatsapp' and public.whatsapp_eh_admin());
