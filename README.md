# Lyfe

A shared life admin, check-in and family hub for Danny and Corinne, built to grow into an App Store product.

## What's in version 1

- **Home hub** with a tile for each space. Life admin and Us are live; calendar, budget, meals and shopping show as coming soon.
- **Life admin:** brain dump with an inbox, six core categories plus your own, recurring items with due dates, a morning plan that suggests 3 items each and 1 for the two of you, and a Today list where unfinished items roll over.
- **Us:** a daily check-in (mood, energy, one line, appreciation, needs, a rotating question, an optional private note). Answers unlock once you've both checked in. Reactions and replies, a streak, and the Sunday "state of us" session.
- **Notifications:** morning plan and evening check-in nudges at each person's own times, a 30-day and 7-day heads-up on due dates, a "you've both checked in" alert and a Sunday reminder. Sent every 15 minutes by Supabase's scheduler calling `/api/nudges`.
- **Talk it out:** speak or type a ramble; Claude splits it into items with categories, owners and dates, asks up to two questions, and nothing is saved until you approve. "Just me" items stay hidden from everyone else.
- **Family:** add children or other family members without a login; adults join with the invite code.

## How it's built

- Next.js (App Router) on Vercel, styled with Tailwind.
- Supabase for sign-in (email and password), the Postgres database and row-level security, so each household only ever sees its own data.
- `supabase/schema.sql` creates every table, rule and function. `supabase/upgrade-v2.sql` is only for a database set up before notifications and Talk it out existed. `supabase/nudges-schedule.sql` switches on the 15-minute nudge check. `supabase/our-starter-items.sql` loads our own Boat and Cabin categories and recurring items.
- Add the app to your phone's home screen from Safari (Share > Add to Home Screen).

## Setting it up

Follow the setup guide in the Lyfe docs. In short:

1. Create a Supabase project and run `supabase/schema.sql` in the SQL Editor.
2. In Authentication, turn off "Confirm email" so you can sign in straight away.
3. Put this code in a GitHub repository and import it into Vercel with the two variables in `.env.example`.
4. Add the Vercel address to Supabase's URL settings, then sign in on your phone.

## Running it on a computer

```bash
cp .env.example .env.local   # then fill in your Supabase URL and key
npm install
npm run dev
```

## Adding a new space later

1. Add it to `SPACES` in `src/lib/spaces.ts`.
2. Build its pages under `src/app/<space>/`, using the shared household, members and categories.
3. Switch it on for a household in the `spaces` table.
