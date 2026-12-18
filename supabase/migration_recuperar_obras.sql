-- ==============================================================================
-- MIGRAÇÃO: RECUPERAR OBRAS EXCLUÍDAS PELO APP E TRAVAR EXCLUSÕES (TXC)
-- Execute no SQL Editor do Supabase (projeto TxC), depois de
-- migration_historico_obras.sql e migration_protecao_exclusao_usuario.sql.
-- Pode ser executado mais de uma vez com segurança. Nenhuma obra é alterada.
--
-- 1. Só Dev apaga obra e só Dev/Admin cria ou altera. Remove as permissões
--    antigas "using (true)", que deixavam qualquer um (até sem login) apagar.
-- 2. Dev vê as obras excluídas e as restaura pela tela inicial do app
--    (botão "Recuperar obras"), a partir da cópia que o histórico guarda.
-- ==============================================================================

begin;

-- ─── 1. Permissões de escrita em projetos ───
alter table public.projetos enable row level security;

do $$
declare
  p record;
begin
  -- Apaga toda permissão de escrita existente (nomes variam entre migrations antigas)
  for p in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'projetos' and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
  loop
    execute format('drop policy %I on public.projetos', p.policyname);
  end loop;
end;
$$;

-- Leitura continua livre, como hoje (uma policy "ALL" removida acima também dava leitura)
drop policy if exists "projetos_select_role" on public.projetos;
create policy "projetos_select_role" on public.projetos for select using (true);

create policy "projetos_insert_role" on public.projetos
  for insert with check (public.get_user_role(auth.uid()) in ('dev', 'admin'));

create policy "projetos_update_role" on public.projetos
  for update
  using (public.get_user_role(auth.uid()) in ('dev', 'admin'))
  with check (public.get_user_role(auth.uid()) in ('dev', 'admin'));

create policy "projetos_delete_role" on public.projetos
  for delete using (public.get_user_role(auth.uid()) = 'dev');

-- ─── 2. Obras excluídas: listar e restaurar (somente Dev) ───
create or replace function public.obras_excluidas()
returns table (historico_id bigint, projeto_id text, nome text, n_atividades integer, excluida_em timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if public.get_user_role(auth.uid()) <> 'dev' then
    raise exception 'Acesso negado: apenas Dev pode recuperar obras.';
  end if;
  return query
    select distinct on (h.projeto_id) h.id, h.projeto_id, h.nome, h.n_atividades, h.salvo_em
    from public.projetos_historico h
    where h.operacao = 'DELETE'
      and not exists (select 1 from public.projetos p where p.id = h.projeto_id)
    order by h.projeto_id, h.salvo_em desc;
end;
$$;

create or replace function public.restaurar_obra_excluida(p_historico_id bigint)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  h public.projetos_historico;
begin
  if public.get_user_role(auth.uid()) <> 'dev' then
    raise exception 'Acesso negado: apenas Dev pode recuperar obras.';
  end if;
  select * into h from public.projetos_historico where id = p_historico_id and operacao = 'DELETE';
  if not found then
    raise exception 'Cópia % de obra excluída não encontrada.', p_historico_id;
  end if;
  -- Nunca sobrescreve: se a obra já existe, não faz nada
  insert into public.projetos (id, nome, user_id, dados)
  values (h.projeto_id, coalesce(h.nome, 'Sem nome'), (select u.id from auth.users u where u.id = h.user_id), h.dados)
  on conflict (id) do nothing;
  if not found then
    raise exception 'A obra "%" já existe; nada foi alterado.', h.nome;
  end if;
  return format('Obra "%s" recuperada com %s atividades.', h.nome, h.n_atividades);
end;
$$;

revoke execute on function public.obras_excluidas() from public, anon;
revoke execute on function public.restaurar_obra_excluida(bigint) from public, anon;
grant execute on function public.obras_excluidas() to authenticated;
grant execute on function public.restaurar_obra_excluida(bigint) to authenticated;

commit;

-- Conferência (só leitura): quem pode gravar/apagar obras, gatilho e exclusões guardadas.
select 'permissão em projetos' as item, cmd || ' - ' || policyname || ': ' || coalesce(qual, with_check, '') as situacao
from pg_policies where schemaname = 'public' and tablename = 'projetos'
union all
select 'gatilho do histórico', tgname || case when tgenabled = 'O' then ': ativo' else ': DESATIVADO' end
from pg_trigger where tgrelid = 'public.projetos'::regclass and tgname = 'trg_projetos_historico'
union all
select 'exclusões guardadas', count(*)::text from public.projetos_historico where operacao = 'DELETE'
union all
select 'vínculo com usuário', conrelid::regclass::text || ': ' || pg_get_constraintdef(oid)
from pg_constraint
where contype = 'f' and confrelid = 'auth.users'::regclass
  and conrelid in ('public.projetos'::regclass, 'public.atividades'::regclass);
