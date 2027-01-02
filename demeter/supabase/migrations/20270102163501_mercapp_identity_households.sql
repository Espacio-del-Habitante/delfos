-- Migración definitiva de identidad de MercApp.
-- Solo crea objetos en mercapp. Referencia auth.users y auth.uid(); no altera Auth.
-- No crea triggers sobre auth.users. No concede permisos a anon ni a public.
-- La incorporación de terceros queda fuera: no hay alta directa de membresías.

create schema if not exists mercapp;

revoke all on schema mercapp from public, anon, authenticated, service_role;
grant usage on schema mercapp to authenticated, service_role;

create table mercapp.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table mercapp.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  created_by uuid references mercapp.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table mercapp.household_members (
  household_id uuid not null references mercapp.households (id) on delete cascade,
  user_id uuid not null references mercapp.profiles (id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

create index household_members_user_id_idx on mercapp.household_members (user_id);
create index households_created_by_idx on mercapp.households (created_by);

alter table mercapp.profiles enable row level security;
alter table mercapp.profiles force row level security;
alter table mercapp.households enable row level security;
alter table mercapp.households force row level security;
alter table mercapp.household_members enable row level security;
alter table mercapp.household_members force row level security;

create or replace function mercapp.is_household_member(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from mercapp.household_members m
    where m.household_id = p_household_id
      and m.user_id = (select auth.uid())
  );
$$;

create or replace function mercapp.is_household_owner(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from mercapp.household_members m
    where m.household_id = p_household_id
      and m.user_id = (select auth.uid())
      and m.role = 'owner'
  );
$$;

create or replace function mercapp.bootstrap_account(
  p_display_name text,
  p_household_name text default 'Mi hogar'
)
returns table (profile_id uuid, household_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  hid uuid;
  clean_name text := btrim(coalesce(p_display_name, ''));
  clean_household text := btrim(coalesce(p_household_name, ''));
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  if not exists (select 1 from auth.users u where u.id = uid) then
    raise exception 'user required';
  end if;
  if char_length(clean_name) < 1 or char_length(clean_name) > 80 then
    raise exception 'invalid display name';
  end if;
  if char_length(clean_household) < 1 or char_length(clean_household) > 80 then
    raise exception 'invalid household name';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(uid::text, 7303));

  insert into mercapp.profiles (id, display_name)
  values (uid, clean_name)
  on conflict (id) do nothing;

  select m.household_id
    into hid
  from mercapp.household_members m
  where m.user_id = uid
  order by case when m.role = 'owner' then 0 else 1 end, m.created_at, m.household_id
  limit 1;

  if hid is null then
    insert into mercapp.households (name, created_by)
    values (clean_household, uid)
    returning id into hid;

    insert into mercapp.household_members (household_id, user_id, role)
    values (hid, uid, 'owner');
  end if;

  profile_id := uid;
  household_id := hid;
  return next;
end;
$$;

create or replace function mercapp.leave_household(p_household_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  member_role text;
  other_members integer;
  other_owners integer;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_household_id::text, 7303));

  select m.role
    into member_role
  from mercapp.household_members m
  where m.household_id = p_household_id
    and m.user_id = uid;

  if member_role is null then
    raise exception 'not a member';
  end if;

  select count(*)
    into other_members
  from mercapp.household_members m
  where m.household_id = p_household_id
    and m.user_id <> uid;

  select count(*)
    into other_owners
  from mercapp.household_members m
  where m.household_id = p_household_id
    and m.user_id <> uid
    and m.role = 'owner';

  if member_role = 'owner' and other_owners = 0 and other_members > 0 then
    raise exception 'last owner';
  end if;

  if other_members = 0 then
    delete from mercapp.households h where h.id = p_household_id;
  else
    delete from mercapp.household_members m
    where m.household_id = p_household_id
      and m.user_id = uid;
  end if;
end;
$$;

create or replace function mercapp.touch_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.id is distinct from old.id or new.created_at is distinct from old.created_at then
    raise exception 'profile field is not editable';
  end if;
  new.display_name := btrim(new.display_name);
  new.updated_at := now();
  return new;
end;
$$;

create or replace function mercapp.protect_household_columns()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.created_at is distinct from old.created_at then
    raise exception 'household field is not editable';
  end if;
  -- El borrado de cuenta pone created_by en null. El cliente no tiene UPDATE sobre esa columna.
  if new.created_by is distinct from old.created_by and new.created_by is not null then
    raise exception 'household field is not editable';
  end if;
  new.name := btrim(new.name);
  return new;
end;
$$;

create or replace function mercapp.guard_household_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_household uuid;
  target_user uuid;
  remaining_owners integer;
  remaining_members integer;
begin
  if tg_op = 'UPDATE' then
    if new.household_id is distinct from old.household_id
       or new.user_id is distinct from old.user_id
       or new.created_at is distinct from old.created_at then
      raise exception 'membership field is not editable';
    end if;
    target_household := old.household_id;
    target_user := old.user_id;
    if old.role = 'owner' and new.role is distinct from 'owner' then
      select count(*) into remaining_owners
      from mercapp.household_members m
      where m.household_id = target_household
        and m.role = 'owner'
        and m.user_id <> target_user;
      select count(*) into remaining_members
      from mercapp.household_members m
      where m.household_id = target_household
        and m.user_id <> target_user;
      if remaining_owners = 0 and remaining_members > 0 then
        raise exception 'last owner';
      end if;
    end if;
    return new;
  end if;

  target_household := old.household_id;
  target_user := old.user_id;

  if exists (select 1 from mercapp.households h where h.id = target_household)
     and old.role = 'owner' then
    select count(*) into remaining_owners
    from mercapp.household_members m
    where m.household_id = target_household
      and m.role = 'owner'
      and m.user_id <> target_user;
    select count(*) into remaining_members
    from mercapp.household_members m
    where m.household_id = target_household
      and m.user_id <> target_user;
    if remaining_owners = 0 and remaining_members > 0 then
      raise exception 'last owner';
    end if;
  end if;

  return old;
end;
$$;

create or replace function mercapp.prepare_profile_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  owned record;
  replacement uuid;
begin
  for owned in
    select m.household_id
    from mercapp.household_members m
    where m.user_id = old.id
      and m.role = 'owner'
  loop
    if not exists (
      select 1
      from mercapp.household_members m
      where m.household_id = owned.household_id
        and m.role = 'owner'
        and m.user_id <> old.id
    ) then
      select m.user_id
        into replacement
      from mercapp.household_members m
      where m.household_id = owned.household_id
        and m.user_id <> old.id
      order by m.created_at, m.user_id
      limit 1;

      if replacement is not null then
        update mercapp.household_members m
        set role = 'owner'
        where m.household_id = owned.household_id
          and m.user_id = replacement;
      end if;
    end if;
  end loop;

  return old;
end;
$$;

create or replace function mercapp.delete_empty_household()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from mercapp.household_members m
    where m.household_id = old.household_id
  ) then
    delete from mercapp.households h where h.id = old.household_id;
  end if;
  return old;
end;
$$;

create trigger profiles_touch
  before update on mercapp.profiles
  for each row execute function mercapp.touch_profile();

create trigger profiles_prepare_delete
  before delete on mercapp.profiles
  for each row execute function mercapp.prepare_profile_delete();

create trigger households_protect_columns
  before update on mercapp.households
  for each row execute function mercapp.protect_household_columns();

create trigger household_members_guard
  before update or delete on mercapp.household_members
  for each row execute function mercapp.guard_household_member();

create trigger household_members_delete_empty
  after delete on mercapp.household_members
  for each row execute function mercapp.delete_empty_household();

revoke all on function mercapp.is_household_member(uuid) from public, anon, authenticated, service_role;
revoke all on function mercapp.is_household_owner(uuid) from public, anon, authenticated, service_role;
revoke all on function mercapp.bootstrap_account(text, text) from public, anon, authenticated, service_role;
revoke all on function mercapp.leave_household(uuid) from public, anon, authenticated, service_role;
revoke all on function mercapp.touch_profile() from public, anon, authenticated, service_role;
revoke all on function mercapp.protect_household_columns() from public, anon, authenticated, service_role;
revoke all on function mercapp.guard_household_member() from public, anon, authenticated, service_role;
revoke all on function mercapp.prepare_profile_delete() from public, anon, authenticated, service_role;
revoke all on function mercapp.delete_empty_household() from public, anon, authenticated, service_role;

grant execute on function mercapp.is_household_member(uuid) to authenticated;
grant execute on function mercapp.is_household_owner(uuid) to authenticated;
grant execute on function mercapp.bootstrap_account(text, text) to authenticated;
grant execute on function mercapp.leave_household(uuid) to authenticated;

create policy profiles_select_own
  on mercapp.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy profiles_update_own
  on mercapp.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy households_select_member
  on mercapp.households for select to authenticated
  using (mercapp.is_household_member(id));

create policy households_update_owner
  on mercapp.households for update to authenticated
  using (mercapp.is_household_owner(id))
  with check (mercapp.is_household_owner(id));

create policy household_members_select_member
  on mercapp.household_members for select to authenticated
  using (mercapp.is_household_member(household_id));

revoke all on table mercapp.profiles from public, anon, authenticated, service_role;
revoke all on table mercapp.households from public, anon, authenticated, service_role;
revoke all on table mercapp.household_members from public, anon, authenticated, service_role;

grant select on table mercapp.profiles to authenticated;
grant update (display_name) on table mercapp.profiles to authenticated;
grant select on table mercapp.households to authenticated;
grant update (name) on table mercapp.households to authenticated;
grant select on table mercapp.household_members to authenticated;

grant select, insert, update, delete on table mercapp.profiles to service_role;
grant select, insert, update, delete on table mercapp.households to service_role;
grant select, insert, update, delete on table mercapp.household_members to service_role;
