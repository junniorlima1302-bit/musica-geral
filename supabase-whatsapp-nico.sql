-- Liga/desliga o Nicó em cada conversa — rode UMA vez no Supabase → SQL Editor.
alter table public.whatsapp_contatos add column if not exists nico_off boolean not null default false;
