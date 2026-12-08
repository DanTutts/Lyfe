-- Lyfe v3: family roles, invites, kids' access, suggestions and kids' check-ins.
-- Run once in the Supabase SQL Editor. Safe to run again.

-- ---------------------------------------------------------------- columns

alter table public.members add column if not exists role text not null default 'member';
alter table public.members drop constraint if exists members_role_check;
alter table public.members add constraint members_role_check check (role in ('admin', 'member'));
alter table public.members add column if not exists email text;
-- What a child can see. Ignored for adults, who see everything.
alter table public.members add column if not exists can_see_spaces text[] not null default '{admin}';
alter table public.members add column if not exists can_see_categories uuid[] not null default '{}';

alter table public.items drop constraint if exists items_state_check;
alter table public.items add constraint items_state_check
  check (state in ('suggested', 'inbox', 'backlog', 'done', 'snoozed', 'dropped'));

-- A child's check-in can be kept to themselves (shared = false).
alter table public.checkins add column if not exists shared boolean not null default true;

-- The first person in each household is its admin.
update public.members set role = 'admin'
where id in (
  select distinct on (household_id) id from public.members
  where user_id is not null order by household_id, created_at
) and role <> 'admin';

-- ---------------------------------------------------------------- invites

create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  code text not null unique default upper(substr(encode(gen_random_bytes(5), 'hex'), 1, 8)),
  name text not null,
  email text,
  kind text not null default 'adult' check (kind in ('adult', 'child')),
  member_id uuid references public.members on delete cascade, -- set when giving an existing child a login
  created_by uuid references public.members on delete set null,
  used_by uuid references auth.users on delete set null,
  used_at timestamptz,
  expires_at timestamptz not null default now() + interval '14 days',
  created_at timestamptz not null default now()
);
alter table public.invites add column if not exists make_admin boolean not null default false;
alter table public.invites enable row level security;

-- ---------------------------------------------------------------- helpers

create or replace function public.is_admin(hh uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where household_id = hh and user_id = auth.uid() and role = 'admin')
$$;

create or replace function public.my_kind(hh uuid)
returns text language sql stable security definer set search_path = public as $$
  select kind from members where household_id = hh and user_id = auth.uid() limit 1
$$;

create or replace function public.member_kind(mid uuid)
returns text language sql stable security definer set search_path = public as $$
  select kind from members where id = mid
$$;

create or replace function public.child_can_see(hh uuid, cat uuid, owner uuid, creator uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select (cat is not null and cat = any(m.can_see_categories)) or owner = m.id or creator = m.id
    from members m where m.household_id = hh and m.user_id = auth.uid() limit 1
  ), false)
$$;

-- Only an admin can change someone's role, type, access or login.
create or replace function public.guard_member_changes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('lyfe.bypass', true), '') = 'on' then return new; end if;
  if not public.is_admin(old.household_id) and (
    new.role is distinct from old.role or new.kind is distinct from old.kind
    or new.can_see_spaces is distinct from old.can_see_spaces
    or new.can_see_categories is distinct from old.can_see_categories
    or new.user_id is distinct from old.user_id or new.household_id is distinct from old.household_id
  ) then
    raise exception 'Only a household admin can change that';
  end if;
  return new;
end $$;

drop trigger if exists members_guard on public.members;
create trigger members_guard before update on public.members
  for each row execute function public.guard_member_changes();

-- ---------------------------------------------------------------- policies

drop policy if exists "households: members update" on public.households;
create policy "households: admin update" on public.households
  for update using (public.is_admin(id));

drop policy if exists "members: household" on public.members;
drop policy if exists "members: read" on public.members;
drop policy if exists "members: admin adds" on public.members;
drop policy if exists "members: admin or self updates" on public.members;
drop policy if exists "members: admin removes" on public.members;
create policy "members: read" on public.members
  for select using (household_id in (select public.my_household_ids()));
create policy "members: admin adds" on public.members
  for insert with check (public.is_admin(household_id));
create policy "members: admin or self updates" on public.members
  for update using (public.is_admin(household_id) or id = public.my_member_id(household_id));
create policy "members: admin removes" on public.members
  for delete using (public.is_admin(household_id) and user_id is distinct from auth.uid());

drop policy if exists "invites: admin" on public.invites;
create policy "invites: admin" on public.invites
  for all using (public.is_admin(household_id)) with check (public.is_admin(household_id));

-- Shared tables: everyone in the household reads; only adults change them.
do $$
declare t text;
begin
  foreach t in array array['spaces', 'categories', 'today_picks', 'reactions', 'prompts', 'weekly_sessions'] loop
    execute format('drop policy if exists "%1$s: household" on public.%1$I', t);
    execute format('drop policy if exists "%1$s: read" on public.%1$I', t);
    execute format('drop policy if exists "%1$s: adults write" on public.%1$I', t);
    execute format('create policy "%1$s: read" on public.%1$I for select using (household_id in (select public.my_household_ids()))', t);
    execute format(
      'create policy "%1$s: adults write" on public.%1$I for all using (household_id in (select public.my_household_ids()) and public.my_kind(household_id) = ''adult'') with check (household_id in (select public.my_household_ids()) and public.my_kind(household_id) = ''adult'')',
      t);
  end loop;
end $$;

-- Items: adults see everything shared; children see their allowed categories and their own.
-- Children can only add suggestions, which a parent approves.
drop policy if exists "items: read" on public.items;
drop policy if exists "items: add" on public.items;
drop policy if exists "items: change" on public.items;
drop policy if exists "items: delete" on public.items;
create policy "items: read" on public.items
  for select using (
    household_id in (select public.my_household_ids())
    and (private_to is null or private_to = public.my_member_id(household_id))
    and (public.my_kind(household_id) = 'adult' or public.child_can_see(household_id, category_id, owner_id, created_by))
  );
create policy "items: add" on public.items
  for insert with check (
    household_id in (select public.my_household_ids())
    and (private_to is null or private_to = public.my_member_id(household_id))
    and (public.my_kind(household_id) = 'adult' or (state = 'suggested' and created_by = public.my_member_id(household_id)))
  );
create policy "items: change" on public.items
  for update using (
    household_id in (select public.my_household_ids())
    and (private_to is null or private_to = public.my_member_id(household_id))
    and (public.my_kind(household_id) = 'adult' or (state = 'suggested' and created_by = public.my_member_id(household_id)))
  ) with check (
    household_id in (select public.my_household_ids())
    and (private_to is null or private_to = public.my_member_id(household_id))
    and (public.my_kind(household_id) = 'adult' or (state = 'suggested' and created_by = public.my_member_id(household_id)))
  );
create policy "items: delete" on public.items
  for delete using (
    household_id in (select public.my_household_ids())
    and (private_to is null or private_to = public.my_member_id(household_id))
    and (public.my_kind(household_id) = 'adult' or (state = 'suggested' and created_by = public.my_member_id(household_id)))
  );

-- Check-ins: your own always. Adults see each other's once they've checked in,
-- and a child's only when the child chose to share it. Children never see adults'.
drop policy if exists "checkins: read own, or others once I've checked in" on public.checkins;
drop policy if exists "checkins: read" on public.checkins;
create policy "checkins: read" on public.checkins
  for select using (
    household_id in (select public.my_household_ids())
    and (
      member_id = public.my_member_id(household_id)
      or (
        public.my_kind(household_id) = 'adult'
        and (
          (public.member_kind(member_id) = 'adult' and public.i_checked_in(household_id, day))
          or (public.member_kind(member_id) = 'child' and shared)
        )
      )
    )
  );

-- ---------------------------------------------------------------- household setup

create or replace function public.create_household(p_name text, p_my_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare hh uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select household_id into hh from members where user_id = auth.uid() order by created_at limit 1;
  if hh is not null then return hh; end if;

  insert into households (name) values (p_name) returning id into hh;
  insert into members (household_id, user_id, name, colour, role) values (hh, auth.uid(), p_my_name, '#3B6FD6', 'admin');
  insert into spaces (household_id, key, enabled) values
    (hh, 'admin', true), (hh, 'us', true), (hh, 'calendar', false), (hh, 'meals', false), (hh, 'shopping', false), (hh, 'budget', false);
  insert into categories (household_id, name, colour, is_core, sort) values
    (hh, 'Home', '#FEF3E2', true, 1), (hh, 'Money', '#E8F5EC', true, 2), (hh, 'Family', '#FCE7F0', true, 3),
    (hh, 'Us', '#EFE8FA', true, 4), (hh, 'Health', '#E3F6F4', true, 5), (hh, 'Admin', '#F1ECFA', true, 6);
  insert into prompts (household_id, kind, text) values
    (hh, 'question', 'What made you laugh this week?'),
    (hh, 'question', 'What''s one thing you''re looking forward to?'),
    (hh, 'question', 'What''s something small I did that helped?'),
    (hh, 'question', 'What''s on your mind that you haven''t said yet?'),
    (hh, 'question', 'What''s one thing we should do more of?'),
    (hh, 'question', 'What''s stressing you that I could take off your plate?'),
    (hh, 'question', 'What did you learn this week?'),
    (hh, 'question', 'What''s a memory of us you love?'),
    (hh, 'question', 'If you had a free day tomorrow, how would you spend it?'),
    (hh, 'question', 'What would make this weekend great?'),
    (hh, 'us', 'Phone-free dinner'), (hh, 'us', 'A walk together after dinner'), (hh, 'us', 'Plan a date night'),
    (hh, 'us', 'Cook something new together'), (hh, 'us', 'Leave each other a short note'),
    (hh, 'us', 'Breakfast out on the weekend'), (hh, 'us', 'Watch the sunset together'),
    (hh, 'us', '20 minutes of chat, screens off'), (hh, 'us', 'Plan the next trip away'), (hh, 'us', 'Make a playlist together');
  return hh;
end $$;

-- What a join page shows before someone accepts.
create or replace function public.invite_details(p_code text)
returns table (household text, name text, kind text) language sql stable security definer set search_path = public as $$
  select h.name, i.name, i.kind from invites i join households h on h.id = i.household_id
  where i.code = upper(trim(p_code)) and i.used_at is null and i.expires_at > now()
$$;

-- Accepts a personal invite code, or the household's shared code (adults only).
create or replace function public.join_household(p_code text, p_my_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare hh uuid; inv invites%rowtype;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select household_id into hh from members where user_id = auth.uid() order by created_at limit 1;
  if hh is not null then return hh; end if;

  select * into inv from invites
    where code = upper(trim(p_code)) and used_at is null and expires_at > now();
  if found then
    perform set_config('lyfe.bypass', 'on', true);
    if inv.member_id is not null then
      update members set user_id = auth.uid() where id = inv.member_id and user_id is null;
    else
      insert into members (household_id, user_id, name, email, kind, colour, role)
        values (inv.household_id, auth.uid(), coalesce(nullif(trim(p_my_name), ''), inv.name), inv.email, inv.kind,
                case when inv.kind = 'child' then '#2A9D8F' else '#E8613C' end,
                case when inv.make_admin and inv.kind = 'adult' then 'admin' else 'member' end);
    end if;
    update invites set used_by = auth.uid(), used_at = now() where id = inv.id;
    return inv.household_id;
  end if;

  select id into hh from households where invite_code = upper(trim(p_code));
  if hh is null then raise exception 'That code doesn''t match an invite. Check it and try again.'; end if;
  insert into members (household_id, user_id, name, colour) values (hh, auth.uid(), p_my_name, '#E8613C')
    on conflict (household_id, user_id) do nothing;
  return hh;
end $$;

grant execute on function public.invite_details(text) to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to service_role;
