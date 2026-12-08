-- Only needed if you ran an earlier schema.sql BEFORE notifications and Talk it out were added.
-- A fresh setup gets all of this from schema.sql.

alter table public.items add column if not exists private_to uuid references public.members on delete cascade;

drop policy if exists "items: household" on public.items;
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

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  member_id uuid not null references public.members on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.nudge_log (
  member_id uuid not null references public.members on delete cascade,
  kind text not null,
  day date not null,
  sent_at timestamptz not null default now(),
  primary key (member_id, kind, day)
);

create table if not exists public.ai_usage (
  household_id uuid not null references public.households on delete cascade,
  day date not null,
  count int not null default 0,
  primary key (household_id, day)
);

alter table public.push_subscriptions enable row level security;
alter table public.nudge_log enable row level security;
alter table public.ai_usage enable row level security;

create policy "push: owner only" on public.push_subscriptions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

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
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to service_role;
