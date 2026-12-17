-- ==============================================================================
-- MIGRAÇÃO: HISTÓRICO DE VERSÕES DAS OBRAS (TXC)
-- Execute este script no SQL Editor do Supabase (projeto TxC).
-- Pode ser executado mais de uma vez com segurança. Não altera nenhuma obra.
--
-- Antes de cada alteração ou exclusão, o banco guarda a versão anterior da obra:
--   - no máximo uma a cada 15 min por obra, e SEMPRE que a alteração reduzir o
--     número de atividades ou vier de outro usuário, e SEMPRE na exclusão;
--   - versões com mais de 90 dias são limpas (as de exclusão ficam para sempre).
--
-- Ver versões:  select id, projeto_id, nome, n_atividades, operacao, salvo_em
--               from public.projetos_historico order by salvo_em desc;
-- Restaurar:    select public.restaurar_obra(123);   -- id da versão
-- ==============================================================================

create table if not exists public.projetos_historico (
  id bigint generated always as identity primary key,
  projeto_id text not null,
  nome text,
  user_id uuid,
  dados jsonb not null,
  n_atividades integer not null default 0,
  operacao text not null,
  versao_de timestamptz,
  salvo_em timestamptz not null default now()
);

create index if not exists idx_projetos_historico_obra
  on public.projetos_historico(projeto_id, salvo_em desc);

-- Leitura: Dev e Admin. Ninguém grava pela API: só o gatilho abaixo.
alter table public.projetos_historico enable row level security;
drop policy if exists "projetos_historico_select" on public.projetos_historico;
create policy "projetos_historico_select" on public.projetos_historico
  for select using (public.get_user_role(auth.uid()) in ('dev', 'admin'));

create or replace function public.n_atividades_obra(d jsonb)
returns integer
language sql
immutable
as $$
  select case when jsonb_typeof(d->'atividades') = 'array'
    then jsonb_array_length(d->'atividades') else 0 end;
$$;

create or replace function public.guardar_versao_obra()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    if new.dados is not distinct from old.dados then
      return null;
    end if;
    if public.n_atividades_obra(new.dados) >= public.n_atividades_obra(old.dados)
      and new.user_id is not distinct from old.user_id
      and exists (
        select 1 from public.projetos_historico h
        where h.projeto_id = old.id::text and h.salvo_em > now() - interval '15 minutes'
      )
    then
      return null;
    end if;
    delete from public.projetos_historico
    where projeto_id = old.id::text and operacao = 'UPDATE' and salvo_em < now() - interval '90 days';
  end if;

  insert into public.projetos_historico (projeto_id, nome, user_id, dados, n_atividades, operacao, versao_de)
  values (old.id::text, old.nome, old.user_id, old.dados, public.n_atividades_obra(old.dados), tg_op, old.updated_at);
  return null;
end;
$$;

drop trigger if exists trg_projetos_historico on public.projetos;
create trigger trg_projetos_historico
after update or delete on public.projetos
for each row execute function public.guardar_versao_obra();

-- Restaura uma versão (a versão atual da obra também vai para o histórico).
-- A tabela atividades é ressincronizada pelo app no próximo salvamento.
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
  values (h.projeto_id, coalesce(h.nome, 'Sem nome'), h.user_id, h.dados)
  on conflict (id) do update set nome = excluded.nome, dados = excluded.dados, updated_at = now();
  return format('Obra "%s" restaurada com %s atividades.', h.nome, h.n_atividades);
end;
$$;

-- Restauração só pelo painel do Supabase
revoke execute on function public.restaurar_obra(bigint) from public, anon, authenticated;
