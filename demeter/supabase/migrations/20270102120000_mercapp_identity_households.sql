-- Propuesta. No aplicar en el proyecto compartido edh sin revisión y aprobación.
-- Solo toca el esquema mercapp. No crea triggers en auth.users.
-- No expone el esquema en la API ni concede permisos a anon.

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
  created_by uuid not null references mercapp.profiles (id),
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

create or replace function mercapp.create_household(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  hid uuid;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  if not exists (select 1 from mercapp.profiles p where p.id = uid) then
    raise exception 'profile required';
  end if;
  insert into mercapp.households (name, created_by)
  values (btrim(p_name), uid)
  returning id into hid;
  insert into mercapp.household_members (household_id, user_id, role)
  values (hid, uid, 'owner');
  return hid;
end;
$$;

revoke all on function mercapp.is_household_member(uuid) from public, anon;
revoke all on function mercapp.is_household_owner(uuid) from public, anon;
revoke all on function mercapp.create_household(text) from public, anon;
grant execute on function mercapp.is_household_member(uuid) to authenticated;
grant execute on function mercapp.is_household_owner(uuid) to authenticated;
grant execute on function mercapp.create_household(text) to authenticated;

create policy profiles_select_own
  on mercapp.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy profiles_insert_own
  on mercapp.profiles for insert to authenticated
  with check ((select auth.uid()) = id);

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

create policy household_members_insert_owner
  on mercapp.household_members for insert to authenticated
  with check (
    mercapp.is_household_owner(household_id)
    and role = 'member'
    and user_id <> (select auth.uid())
  );

create policy household_members_delete_owner_or_self
  on mercapp.household_members for delete to authenticated
  using (
    mercapp.is_household_owner(household_id)
    or user_id = (select auth.uid())
  );

revoke all on table mercapp.profiles from public, anon, authenticated, service_role;
revoke all on table mercapp.households from public, anon, authenticated, service_role;
revoke all on table mercapp.household_members from public, anon, authenticated, service_role;

grant select, insert, update on table mercapp.profiles to authenticated;
grant select, update on table mercapp.households to authenticated;
grant select, insert, delete on table mercapp.household_members to authenticated;

grant select, insert, update, delete on table mercapp.profiles to service_role;
grant select, insert, update, delete on table mercapp.households to service_role;
grant select, insert, update, delete on table mercapp.household_members to service_role;
