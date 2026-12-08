-- Optional: load our own categories and recurring items.
-- Run this AFTER you've signed in to Lyfe and created your household.
-- On the line marked CHANGE ME, put the invite code shown in Lyfe's Settings.

do $$
declare
  hh uuid;
  admin_cat uuid;
  boat uuid;
  cabin uuid;
begin
  select id into hh from public.households where invite_code = upper(trim('YOUR-CODE')); -- CHANGE ME
  if hh is null then raise exception 'Household not found: check the invite code'; end if;

  insert into public.categories (household_id, name, colour, sort)
    values (hh, 'Boat', '#E3F0FB', 20) returning id into boat;
  insert into public.categories (household_id, name, colour, sort)
    values (hh, 'Cabin', '#E6F4EA', 21) returning id into cabin;
  select id into admin_cat from public.categories where household_id = hh and name = 'Admin';

  -- Due dates are left empty: add them in the app (tap an item to edit it).
  insert into public.items (household_id, title, category_id, state, repeat_rule) values
    (hh, 'Pay boat rego', boat, 'backlog', 'yearly'),
    (hh, 'Book boat service', boat, 'backlog', 'yearly'),
    (hh, 'Renew boat insurance', boat, 'backlog', 'yearly'),
    (hh, 'Pay car rego', admin_cat, 'backlog', 'yearly'),
    (hh, 'Book car service', admin_cat, 'backlog', 'yearly'),
    (hh, 'Renew car insurance', admin_cat, 'backlog', 'yearly'),
    (hh, 'Renew home and contents insurance', admin_cat, 'backlog', 'yearly'),
    (hh, 'Review health insurance', admin_cat, 'backlog', 'yearly'),
    (hh, 'Clean cabin gutters', cabin, 'backlog', 'yearly'),
    (hh, 'Book cabin pest control', cabin, 'backlog', 'yearly'),
    (hh, 'Cabin maintenance check', cabin, 'backlog', 'quarterly');
end $$;
