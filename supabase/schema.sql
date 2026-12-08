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
