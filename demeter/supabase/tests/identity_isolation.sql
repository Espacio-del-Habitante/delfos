-- Pruebas ejecutables de identidad. Solo base local desechable. No ejecutar en edh.

\set ON_ERROR_STOP on

create or replace function pg_temp.as_user(p_uid uuid)
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', p_uid)::text, true);
  execute 'set local role authenticated';
end;
$$;

create or replace function pg_temp.as_anon()
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
end;
$$;

create or replace function pg_temp.expect_fail(p_sql text)
returns void
language plpgsql
as $$
begin
  begin
    execute p_sql;
  exception
    when others then
      return;
  end;
  raise exception 'se esperaba un fallo: %', p_sql;
end;
$$;

insert into auth.users (id) values
  ('00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-000000000003');

begin;
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
select profile_id, household_id
from mercapp.bootstrap_account('Ana Desarrollo', 'Casa Ana')
\gset ana_
commit;

begin;
select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
select profile_id, household_id
from mercapp.bootstrap_account('Luis Desarrollo', 'Casa Luis')
\gset luis_
commit;

do $$
begin
  if (select count(*) from mercapp.profiles) <> 2 then
    raise exception 'bootstrap no creo los perfiles';
  end if;
  if (select count(*) from mercapp.households) <> 2 then
    raise exception 'bootstrap no creo los hogares';
  end if;
  if (select count(*) from mercapp.household_members where role = 'owner') <> 2 then
    raise exception 'bootstrap no dejo propietarios';
  end if;
end;
$$;

begin;
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
select household_id
from mercapp.bootstrap_account('Otro nombre', 'Otra casa')
\gset ana_again_
commit;

do $$
begin
  if (select count(*) from mercapp.households) <> 2 then
    raise exception 'bootstrap no fue idempotente';
  end if;
  if (select display_name from mercapp.profiles where id = '00000000-0000-4000-8000-000000000001') <> 'Ana Desarrollo' then
    raise exception 'bootstrap idempotente piso el perfil';
  end if;
end;
$$;

begin;
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$
declare
  visible integer;
begin
  select count(*) into visible from mercapp.profiles;
  if visible <> 1 then
    raise exception 'A vio perfiles ajenos';
  end if;
  select count(*) into visible from mercapp.households;
  if visible <> 1 then
    raise exception 'A vio hogares ajenos';
  end if;
  select count(*) into visible from mercapp.household_members;
  if visible <> 1 then
    raise exception 'A vio membresias ajenas';
  end if;
  update mercapp.profiles set display_name = 'Ana Casa' where id = '00000000-0000-4000-8000-000000000001';
  if not found then
    raise exception 'A no pudo editar su nombre';
  end if;
  update mercapp.households set name = 'Casa Ana editada' where id = (select household_id from mercapp.household_members where user_id = '00000000-0000-4000-8000-000000000001');
  if not found then
    raise exception 'A no pudo editar su hogar';
  end if;
end;
$$;
select pg_temp.expect_fail($sql$update mercapp.profiles set id = '00000000-0000-4000-8000-000000000002'$sql$);
select pg_temp.expect_fail($sql$update mercapp.profiles set created_at = now()$sql$);
select pg_temp.expect_fail($sql$insert into mercapp.profiles (id, display_name) values ('00000000-0000-4000-8000-000000000001', 'Intrusa')$sql$);
select pg_temp.expect_fail($sql$insert into mercapp.household_members (household_id, user_id, role) select id, '00000000-0000-4000-8000-000000000002', 'member' from mercapp.households$sql$);
select pg_temp.expect_fail($sql$update mercapp.household_members set role = 'member'$sql$);
select pg_temp.expect_fail($sql$delete from mercapp.household_members$sql$);
do $$
declare
  changed integer;
begin
  update mercapp.households
  set name = 'Robada'
  where id = (
    select household_id
    from mercapp.household_members
    where user_id = '00000000-0000-4000-8000-000000000002'
  );
  get diagnostics changed = row_count;
  if changed <> 0 then
    raise exception 'A actualizo el hogar de B';
  end if;
end;
$$;
select pg_temp.expect_fail($sql$select * from veritas.fixture_guard$sql$);
commit;

begin;
select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
do $$
declare
  visible integer;
begin
  select count(*) into visible from mercapp.households where name like 'Casa Ana%';
  if visible <> 0 then
    raise exception 'B vio el hogar de A';
  end if;
  update mercapp.households set name = 'Intento' where name like 'Casa Ana%';
  if found then
    raise exception 'B actualizo el hogar de A';
  end if;
end;
$$;
commit;

begin;
select pg_temp.as_anon();
select pg_temp.expect_fail($sql$select * from mercapp.profiles$sql$);
select pg_temp.expect_fail($sql$select * from mercapp.households$sql$);
select pg_temp.expect_fail($sql$select * from mercapp.household_members$sql$);
select pg_temp.expect_fail($sql$select * from mercapp.bootstrap_account('Anon', 'Casa')$sql$);
commit;

begin;
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
select pg_temp.expect_fail($sql$select mercapp.leave_household((select household_id from mercapp.household_members where user_id = '00000000-0000-4000-8000-000000000002'))$sql$);
commit;

-- Alta de un tercero solo en la base local, para certificar el ultimo propietario.
insert into mercapp.household_members (household_id, user_id, role)
select m.household_id, '00000000-0000-4000-8000-000000000002', 'member'
from mercapp.household_members m
where m.user_id = '00000000-0000-4000-8000-000000000001';

begin;
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
select pg_temp.expect_fail($sql$select mercapp.leave_household((select household_id from mercapp.household_members where user_id = auth.uid() and role = 'owner'))$sql$);
commit;

do $$
begin
  if not exists (
    select 1 from mercapp.household_members
    where user_id = '00000000-0000-4000-8000-000000000001' and role = 'owner'
  ) then
    raise exception 'el ultimo propietario fue eliminado';
  end if;
end;
$$;

begin;
select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
select mercapp.leave_household((
  select household_id from mercapp.household_members
  where user_id = '00000000-0000-4000-8000-000000000001'
));
commit;

do $$
begin
  if exists (
    select 1 from mercapp.household_members
    where user_id = '00000000-0000-4000-8000-000000000002'
      and household_id in (
        select household_id from mercapp.household_members
        where user_id = '00000000-0000-4000-8000-000000000001'
      )
  ) then
    raise exception 'el miembro no pudo salir';
  end if;
end;
$$;

-- Borrado de cuenta con otro miembro: se promueve propietario y no queda hogar huerfano.
insert into mercapp.profiles (id, display_name)
values ('00000000-0000-4000-8000-000000000003', 'Sofia Desarrollo');
insert into mercapp.household_members (household_id, user_id, role)
select m.household_id, '00000000-0000-4000-8000-000000000003', 'member'
from mercapp.household_members m
where m.user_id = '00000000-0000-4000-8000-000000000001';

delete from auth.users where id = '00000000-0000-4000-8000-000000000001';

do $$
begin
  if exists (select 1 from mercapp.profiles where id = '00000000-0000-4000-8000-000000000001') then
    raise exception 'el perfil no se borro con la cuenta';
  end if;
  if not exists (
    select 1 from mercapp.household_members
    where user_id = '00000000-0000-4000-8000-000000000003' and role = 'owner'
  ) then
    raise exception 'no se promovio un propietario al borrar la cuenta';
  end if;
  if exists (
    select 1 from mercapp.households h
    where not exists (
      select 1 from mercapp.household_members m where m.household_id = h.id
    )
  ) then
    raise exception 'quedo un hogar huerfano';
  end if;
end;
$$;

delete from auth.users where id = '00000000-0000-4000-8000-000000000003';

do $$
begin
  if exists (
    select 1 from mercapp.households h
    where h.created_by = '00000000-0000-4000-8000-000000000001'
       or not exists (select 1 from mercapp.household_members m where m.household_id = h.id)
  ) then
    raise exception 'el borrado de la ultima cuenta dejo un hogar huerfano';
  end if;
end;
$$;

do $$
begin
  if exists (
    select 1
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'auth' and c.relname = 'users' and not t.tgisinternal
  ) then
    raise exception 'aparecio un trigger sobre auth.users';
  end if;
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'mercapp'
      and p.prosecdef
      and (p.proconfig is null or not exists (
        select 1 from unnest(p.proconfig) cfg where cfg = 'search_path=""'
      ))
  ) then
    raise exception 'una funcion security definer no fija search_path';
  end if;
  if has_function_privilege('anon', 'mercapp.bootstrap_account(text,text)', 'execute') then
    raise exception 'anon puede ejecutar bootstrap_account';
  end if;
  if has_table_privilege('anon', 'mercapp.profiles', 'select') then
    raise exception 'anon puede leer profiles';
  end if;
  if has_table_privilege('authenticated', 'mercapp.household_members', 'insert')
     or has_table_privilege('authenticated', 'mercapp.household_members', 'update')
     or has_table_privilege('authenticated', 'mercapp.household_members', 'delete') then
    raise exception 'authenticated puede mutar membresias';
  end if;
  if has_table_privilege('authenticated', 'veritas.fixture_guard', 'select') then
    raise exception 'la migracion abrio otra aplicacion';
  end if;
end;
$$;

select 'identity isolation ok' as result;
