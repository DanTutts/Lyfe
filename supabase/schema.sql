-- Lyfe database schema
-- Run this whole file once in Supabase: Dashboard > SQL Editor > New query > paste > Run.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text not null unique default upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6)),
  timezone text not null default 'Australia/Sydney',
  created_at timestamptz not null default now()
);

-- Everyone in the family. Adults have a login (user_id); children don't.
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  user_id uuid references auth.users on delete set null,
  name text not null,
  kind text not null default 'adult' check (kind in ('adult', 'child')),
  colour text not null default '#3B6FD6',
  plan_time time not null default '07:30',
  checkin_time time not null default '20:00',
  created_at timestamptz not null default now(),
  unique (household_id, user_id)
);

-- Which spaces (life admin, us, calendar, meals...) a household has switched on.
create table if not exists public.spaces (
  household_id uuid not null references public.households on delete cascade,
  key text not null,
  enabled boolean not null default false,
  primary key (household_id, key)
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  name text not null,
  colour text not null default '#E3F0FB',
  is_core boolean not null default false,
  sort int not null default 100,
  created_at timestamptz not null default now()
);

-- Every brain dump item. owner_id null = both of us.
create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  title text not null,
  notes text,
  category_id uuid references public.categories on delete set null,
  owner_id uuid references public.members on delete set null,
  state text not null default 'inbox' check (state in ('inbox', 'backlog', 'done', 'snoozed', 'dropped')),
  size text check (size in ('quick', 'medium', 'big')),
  due_date date,
  repeat_rule text check (repeat_rule in ('weekly', 'monthly', 'quarterly', 'yearly')),
  rollover_count int not null default 0,
  snoozed_until date,
  private_to uuid references public.members on delete cascade, -- set = "Just me": only that person sees it
  created_by uuid references public.members on delete set null,
  created_at timestamptz not null default now(),
  done_at timestamptz
);

-- What's on whose Today list. member_id null = the "Us" lane.
create table if not exists public.today_picks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  item_id uuid not null references public.items on delete cascade,
  member_id uuid references public.members on delete cascade,
  day date not null,
  done boolean not null default false,
  rolled boolean not null default false,
  created_at timestamptz not null default now(),
  unique (item_id, day)
);

create table if not exists public.checkins (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  member_id uuid not null references public.members on delete cascade,
  day date not null,
  mood int not null check (mood between 1 and 5),
  energy text check (energy in ('low', 'medium', 'high')),
  one_line text,
  appreciate text,
  needs text[] not null default '{}',
  question text,
  answer text,
  created_at timestamptz not null default now(),
  unique (member_id, day)
);

-- Private notes: only the person who wrote them can ever read them.
create table if not exists public.private_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  body text not null,
  created_at timestamptz not null default now(),
  unique (user_id, day)
);

create table if not exists public.reactions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  checkin_id uuid not null references public.checkins on delete cascade,
  member_id uuid not null references public.members on delete cascade,
  kind text not null check (kind in ('love', 'ha', 'reply')),
  body text,
  created_at timestamptz not null default now()
);

create table if not exists public.prompts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  kind text not null check (kind in ('question', 'us')),
  text text not null,
  added_by uuid references public.members on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.weekly_sessions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  week_start date not null,
  wins jsonb not null default '{}',
  talk_prompt text,
  talk_notes text,
  goals jsonb not null default '[]',
  updated_at timestamptz not null default now(),
  unique (household_id, week_start)
);


-- Each phone that has switched on notifications.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  member_id uuid not null references public.members on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

-- Which nudges have gone out, so nobody gets the same one twice.
create table if not exists public.nudge_log (
  member_id uuid not null references public.members on delete cascade,
  kind text not null,
  day date not null,
  sent_at timestamptz not null default now(),
  primary key (member_id, kind, day)
);

-- How many Talk it out requests a household has made each day.
create table if not exists public.ai_usage (
  household_id uuid not null references public.households on delete cascade,
  day date not null,
  count int not null default 0,
  primary key (household_id, day)
);

create index if not exists items_household_state on public.items (household_id, state);
create index if not exists picks_household_day on public.today_picks (household_id, day);
create index if not exists checkins_household_day on public.checkins (household_id, day);

-- ---------------------------------------------------------------------------
-- Helper functions (security definer so policies don't loop)
-- ---------------------------------------------------------------------------

create or replace function public.my_household_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select household_id from members where user_id = auth.uid()
$$;

create or replace function public.my_member_id(hh uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select id from members where household_id = hh and user_id = auth.uid() limit 1
$$;

create or replace function public.i_checked_in(hh uuid, d date)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from checkins c
    join members m on m.id = c.member_id
    where c.household_id = hh and c.day = d and m.user_id = auth.uid()
  )
$$;

-- ---------------------------------------------------------------------------
-- Row level security: you only ever see your own household
-- ---------------------------------------------------------------------------

alter table public.households enable row level security;
alter table public.members enable row level security;
alter table public.spaces enable row level security;
alter table public.categories enable row level security;
alter table public.items enable row level security;
alter table public.today_picks enable row level security;
alter table public.checkins enable row level security;
alter table public.private_notes enable row level security;
alter table public.reactions enable row level security;
alter table public.prompts enable row level security;
alter table public.weekly_sessions enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.nudge_log enable row level security; -- no policies: only the server's secret key reaches it
alter table public.ai_usage enable row level security;  -- no policies: changed only through use_ai_quota()

create policy "households: members read" on public.households
  for select using (id in (select public.my_household_ids()));
create policy "households: members update" on public.households
  for update using (id in (select public.my_household_ids()));

do $$
declare t text;
begin
  foreach t in array array['members', 'spaces', 'categories', 'today_picks', 'reactions', 'prompts', 'weekly_sessions'] loop
    execute format(
      'create policy "%1$s: household" on public.%1$I for all using (household_id in (select public.my_household_ids())) with check (household_id in (select public.my_household_ids()))',
      t);
  end loop;
end $$;

-- Check-ins: you always see your own. You see your partner's only once you've checked in that day.
create policy "checkins: read own, or others once I've checked in" on public.checkins
  for select using (
    household_id in (select public.my_household_ids())
    and (member_id = public.my_member_id(household_id) or public.i_checked_in(household_id, day))
  );
create policy "checkins: write own" on public.checkins
  for insert with check (member_id = public.my_member_id(household_id));
create policy "checkins: update own" on public.checkins
  for update using (member_id = public.my_member_id(household_id));

-- Items: the household sees everything except "Just me" items belonging to someone else.
create policy "items: read" on public.items
  for select using (
    household_id in (select public.my_household_ids())
    and (private_to is null or private_to = public.my_member_id(household_id))
  );
create policy "items: add" on public.items
  for insert with check (
    household_id in (select public.my_household_ids())
    and (private_to is null or private_to = public.my_member_id(household_id))
  );
create policy "items: change" on public.items
  for update using (
    household_id in (select public.my_household_ids())
    and (private_to is null or private_to = public.my_member_id(household_id))
  ) with check (
    household_id in (select public.my_household_ids())
    and (private_to is null or private_to = public.my_member_id(household_id))
  );
create policy "items: delete" on public.items
  for delete using (
    household_id in (select public.my_household_ids())
    and (private_to is null or private_to = public.my_member_id(household_id))
  );

create policy "push: owner only" on public.push_subscriptions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "private notes: owner only" on public.private_notes
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Setting up and joining a household
-- ---------------------------------------------------------------------------

create or replace function public.create_household(p_name text, p_my_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare hh uuid; me uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;

  -- Already in a household (e.g. a double tap): return that one instead of making another.
  select household_id into hh from members where user_id = auth.uid() order by created_at limit 1;
  if hh is not null then return hh; end if;

  insert into households (name) values (p_name) returning id into hh;
  insert into members (household_id, user_id, name, colour)
    values (hh, auth.uid(), p_my_name, '#3B6FD6') returning id into me;

  insert into spaces (household_id, key, enabled) values
    (hh, 'admin', true), (hh, 'us', true),
    (hh, 'calendar', false), (hh, 'meals', false), (hh, 'shopping', false), (hh, 'budget', false);

  insert into categories (household_id, name, colour, is_core, sort) values
    (hh, 'Home', '#FEF3E2', true, 1),
    (hh, 'Money', '#E8F5EC', true, 2),
    (hh, 'Family', '#FCE7F0', true, 3),
    (hh, 'Us', '#EFE8FA', true, 4),
    (hh, 'Health', '#E3F6F4', true, 5),
    (hh, 'Admin', '#F1ECFA', true, 6);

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
    (hh, 'us', 'Phone-free dinner'),
    (hh, 'us', 'A walk together after dinner'),
    (hh, 'us', 'Plan a date night'),
    (hh, 'us', 'Cook something new together'),
    (hh, 'us', 'Leave each other a short note'),
    (hh, 'us', 'Breakfast out on the weekend'),
    (hh, 'us', 'Watch the sunset together'),
    (hh, 'us', '20 minutes of chat, screens off'),
    (hh, 'us', 'Plan the next trip away'),
    (hh, 'us', 'Make a playlist together');

  return hh;
end $$;

create or replace function public.join_household(p_code text, p_my_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare hh uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select id into hh from households where invite_code = upper(trim(p_code));
  if hh is null then raise exception 'No household with that code'; end if;

  insert into members (household_id, user_id, name, colour)
    values (hh, auth.uid(), p_my_name, '#E8613C')
    on conflict (household_id, user_id) do nothing;
  return hh;
end $$;

-- ---------------------------------------------------------------------------
-- Daily rollover: unfinished items move to today; snoozed items wake up
-- ---------------------------------------------------------------------------

create or replace function public.roll_over(p_household uuid, p_day date)
returns void language plpgsql security invoker set search_path = public as $$
begin
  update items set state = 'backlog', snoozed_until = null
    where household_id = p_household and state = 'snoozed' and snoozed_until <= p_day;

  with stale as (
    select distinct on (p.item_id) p.item_id, p.member_id
    from today_picks p
    join items i on i.id = p.item_id
    where p.household_id = p_household and p.day < p_day
      and not p.done and not p.rolled and i.state in ('inbox', 'backlog')
    order by p.item_id, p.day desc
  ), moved as (
    insert into today_picks (household_id, item_id, member_id, day)
    select p_household, item_id, member_id, p_day from stale
    on conflict (item_id, day) do nothing
    returning item_id
  ), bumped as (
    update items set rollover_count = rollover_count + 1
    where id in (select item_id from moved)
    returning id
  )
  update today_picks set rolled = true
    where household_id = p_household and day < p_day and not done and not rolled;
end $$;

-- Counts a Talk it out request; returns false once the daily limit is reached.
create or replace function public.use_ai_quota(p_household uuid, p_day date, p_limit int)
returns boolean language plpgsql security definer set search_path = public as $$
declare used int;
begin
  if p_household not in (select my_household_ids()) then return false; end if;
  insert into ai_usage (household_id, day, count) values (p_household, p_day, 0)
    on conflict (household_id, day) do nothing;
  update ai_usage set count = count + 1
    where household_id = p_household and day = p_day and count < p_limit
    returning count into used;
  return used is not null;
end $$;

grant execute on function public.use_ai_quota(uuid, date, int) to authenticated;
grant execute on function public.create_household(text, text) to authenticated;
grant execute on function public.join_household(text, text) to authenticated;
grant execute on function public.roll_over(uuid, date) to authenticated;

-- Let signed-in users reach the tables (row level security above still decides which rows).
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
-- The server's secret key (used only for sending notifications) needs the same reach.
grant select, insert, update, delete on all tables in schema public to service_role;


-- ===================================================================
-- Family roles, invites and kids (v3)
-- ===================================================================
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
