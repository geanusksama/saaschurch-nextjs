-- Proteção dos bancos das igrejas: tudo em public/app pertence ao postgres (usuário do sistema).
-- Rodar como supabase_admin: docker exec -i <supabase-db> psql -U supabase_admin -d postgres -At < este arquivo
-- Ver docs/RELEASE-CHECKLIST.md, seção 12.
\set ON_ERROR_STOP on
begin;
-- 1) devolve ao postgres (usuário do sistema) o que outro usuário criou em public/app
do $$ declare r record; n int := 0; begin
  for r in select format('alter %s %s owner to postgres',
             case c.relkind when 'S' then 'sequence' when 'v' then 'view' when 'm' then 'materialized view' else 'table' end,
             c.oid::regclass) as cmd
           from pg_class c join pg_namespace s on s.oid = c.relnamespace
           where s.nspname in ('public','app') and c.relkind in ('r','p','S','v','m')
             and pg_get_userbyid(c.relowner) <> 'postgres'
             and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e')
             and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype in ('a','i') and c.relkind = 'S')
  loop execute r.cmd; n := n + 1; raise notice '%', r.cmd; end loop;
  for r in select format('alter %s %s owner to postgres', case p.prokind when 'p' then 'procedure' else 'function' end, p.oid::regprocedure) as cmd
           from pg_proc p join pg_namespace s on s.oid = p.pronamespace
           where s.nspname in ('public','app') and p.prokind in ('f','p')
             and pg_get_userbyid(p.proowner) <> 'postgres'
             and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop execute r.cmd; n := n + 1; raise notice '%', r.cmd; end loop;
  raise notice 'objetos devolvidos ao postgres: %', n;
end $$;

-- 2) proteção: o que for criado em public/app por outro usuário passa para o postgres na hora.
--    Schema próprio (fora do baseline, que só copia public e app). Nunca trava DDL: erro vira aviso.
create schema if not exists manutencao;
revoke all on schema manutencao from public;
create or replace function manutencao.dono_postgres() returns event_trigger language plpgsql as $f$
declare r record;
begin
  if current_user = 'postgres' then return; end if;
  for r in select * from pg_event_trigger_ddl_commands()
           where schema_name in ('public','app') and not in_extension
             and object_type in ('table','view','materialized view','function','procedure')
  loop
    begin
      execute format('alter %s %s owner to postgres', r.object_type, r.object_identity);
    exception when others then
      raise warning 'manutencao.dono_postgres: % — %', r.object_identity, sqlerrm;
    end;
  end loop;
exception when others then
  raise warning 'manutencao.dono_postgres: %', sqlerrm;
end $f$;
comment on function manutencao.dono_postgres() is 'Igrejas (04/12/2026): objeto criado em public/app por outro usuário (ex.: supabase_admin) vira do postgres; sem isso o migrate-self do deploy falha com "must be owner" e o sistema não sobe.';
drop event trigger if exists igreja_dono_postgres;
create event trigger igreja_dono_postgres on ddl_command_end
  when tag in ('CREATE TABLE','CREATE TABLE AS','SELECT INTO','CREATE VIEW','CREATE MATERIALIZED VIEW','CREATE FUNCTION','CREATE PROCEDURE')
  execute function manutencao.dono_postgres();
commit;

-- 3) teste da proteção (desfeito no fim)
begin;
create table public._teste_dono (x int);
create function public._teste_dono_f() returns int language sql as 'select 1';
select 'teste', c.relname, pg_get_userbyid(c.relowner) from pg_class c where c.relname = '_teste_dono'
union all select 'teste', p.proname, pg_get_userbyid(p.proowner) from pg_proc p where p.proname = '_teste_dono_f';
rollback;

-- 4) conferência final
select 'restam_nao_postgres', count(*) from (
  select 1 from pg_class c join pg_namespace s on s.oid=c.relnamespace where s.nspname in ('public','app') and c.relkind in ('r','p','v','m') and pg_get_userbyid(c.relowner)<>'postgres'
  union all select 1 from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname in ('public','app') and pg_get_userbyid(p.proowner)<>'postgres' and not exists (select 1 from pg_depend d where d.objid=p.oid and d.deptype='e')) x;
