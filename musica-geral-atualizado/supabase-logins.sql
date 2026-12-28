-- =====================================================================
-- TROCAR OS LOGINS DA COORDENAÇÃO PARA nome@musicageral.com
-- Rode no Supabase: SQL Editor → New query.
-- Faça em DUAS etapas: primeiro a PRÉVIA, confira, depois APLICAR.
-- (O domínio é só para login: ninguém recebe e-mail nesses endereços.)
-- =====================================================================

create extension if not exists unaccent;

-- ---------------------------------------------------------------------
-- ETAPA 1 — PRÉVIA (não muda nada). Rode só este bloco e confira a lista.
-- O login sugerido é o primeiro nome, sem acento, em minúsculas.
-- Se aparecer "REPETIDO", ajuste esses casos na ETAPA 2 (bloco "ajustes").
-- ---------------------------------------------------------------------
with sugestao as (
  select u.id, u.nome, a.email as login_atual,
         regexp_replace(lower(unaccent(split_part(trim(u.nome), ' ', 1))), '[^a-z0-9._-]', '', 'g') || '@musicageral.com' as login_novo
  from public.usuarios u
  join auth.users a on a.id = u.id
)
select nome, login_atual, login_novo,
       case when count(*) over (partition by login_novo) > 1 then 'REPETIDO' else 'ok' end as situacao
from sugestao
order by login_novo;


-- ---------------------------------------------------------------------
-- ETAPA 2 — APLICAR. Selecione deste ponto até o fim e clique em Run.
-- ---------------------------------------------------------------------
begin;

create temp table novos_logins on commit drop as
select u.id,
       regexp_replace(lower(unaccent(split_part(trim(u.nome), ' ', 1))), '[^a-z0-9._-]', '', 'g') || '@musicageral.com' as login_novo
from public.usuarios u
join auth.users a on a.id = u.id;

-- ajustes manuais (opcional): descomente e troque para resolver nomes repetidos
-- update novos_logins set login_novo = 'juniorlima@musicageral.com'
--   where id = (select id from public.usuarios where nome = 'Júnior Lima');

-- trava se ainda houver login repetido
do $$
begin
  if exists (select login_novo from novos_logins group by login_novo having count(*) > 1) then
    raise exception 'Há logins repetidos. Use o bloco de ajustes antes de aplicar.';
  end if;
end $$;

update auth.users a
   set email = n.login_novo,
       email_confirmed_at = coalesce(a.email_confirmed_at, now()),
       updated_at = now()
  from novos_logins n
 where a.id = n.id;

update auth.identities i
   set identity_data = jsonb_set(coalesce(i.identity_data, '{}'::jsonb), '{email}', to_jsonb(n.login_novo)),
       updated_at = now()
  from novos_logins n
 where i.user_id = n.id and i.provider = 'email';

update public.usuarios u
   set email = n.login_novo
  from novos_logins n
 where u.id = n.id;

commit;

-- Conferência final
select u.nome, a.email as login from public.usuarios u join auth.users a on a.id = u.id order by u.nome;


-- =====================================================================
-- REDEFINIR A SENHA DE ALGUÉM (quando a pessoa esquecer)
-- Troque o login e a senha provisória, rode, e avise a pessoa.
-- Ela entra com a senha provisória e troca em "Minha Conta".
-- =====================================================================
-- update auth.users
--    set encrypted_password = crypt('SenhaProvisoria123', gen_salt('bf')),
--        updated_at = now()
--  where email = 'junior@musicageral.com';
