-- ==============================================================================
-- MIGRAÇÃO: EXCLUIR UM USUÁRIO NÃO PODE APAGAR OBRAS (TXC)
-- Execute no SQL Editor do Supabase (projeto TxC), depois de
-- migration_historico_obras.sql. Pode ser executado mais de uma vez com segurança.
--
-- Problema: em schema.sql, projetos.user_id e atividades.user_id foram criados com
-- "on delete cascade". Excluir um usuário no painel apagava todas as obras em que
-- ele foi o último a salvar. Agora a obra fica, só sem o nome do usuário.
-- Nenhuma obra é alterada por este script.
-- ==============================================================================

begin;

do $$
declare
  c record;
begin
  for c in
    select conrelid::regclass as tabela, conname
    from pg_constraint
    where contype = 'f'
      and confrelid = 'auth.users'::regclass
      and conrelid in ('public.projetos'::regclass, 'public.atividades'::regclass)
  loop
    execute format('alter table %s drop constraint %I', c.tabela, c.conname);
  end loop;
end;
$$;

-- not valid: não falha se houver linha antiga de usuário que já não existe
alter table public.projetos add constraint projetos_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete set null not valid;
alter table public.atividades add constraint atividades_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete set null not valid;

-- Restaurar também funciona quando o usuário da versão já foi excluído
create or replace function public.restaurar_obra(p_historico_id bigint)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  h public.projetos_historico;
begin
  select * into h from public.projetos_historico where id = p_historico_id;
  if not found then
    raise exception 'Versão % não encontrada.', p_historico_id;
  end if;
  insert into public.projetos (id, nome, user_id, dados)
  values (h.projeto_id, coalesce(h.nome, 'Sem nome'), (select u.id from auth.users u where u.id = h.user_id), h.dados)
  on conflict (id) do update set nome = excluded.nome, dados = excluded.dados, updated_at = now();
  return format('Obra "%s" restaurada com %s atividades.', h.nome, h.n_atividades);
end;
$$;
revoke execute on function public.restaurar_obra(bigint) from public, anon, authenticated;

commit;

-- Conferência (só leitura): proteção do usuário, gatilho do histórico, versões já
-- guardadas e quem pode gravar/apagar obras.
select 'vínculo com usuário' as item, conrelid::regclass::text || ': ' || pg_get_constraintdef(oid) as situacao
from pg_constraint
where contype = 'f' and confrelid = 'auth.users'::regclass
  and conrelid in ('public.projetos'::regclass, 'public.atividades'::regclass)
union all
select 'gatilho do histórico', tgname || case when tgenabled = 'O' then ': ativo' else ': DESATIVADO' end
from pg_trigger where tgrelid = 'public.projetos'::regclass and tgname = 'trg_projetos_historico'
union all
select 'versões guardadas', count(*)::text from public.projetos_historico
union all
select 'permissão em projetos', cmd || ' - ' || policyname || ': ' || coalesce(qual, with_check, '')
from pg_policies where schemaname = 'public' and tablename = 'projetos';
