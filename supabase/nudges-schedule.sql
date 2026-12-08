-- Runs Lyfe's nudge check every 15 minutes.
-- Run this once in the Supabase SQL Editor AFTER the app is live on Vercel.
-- Change the two lines marked CHANGE ME first.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('lyfe-nudges') where exists (select 1 from cron.job where jobname = 'lyfe-nudges');

select cron.schedule(
  'lyfe-nudges',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://YOUR-APP.vercel.app/api/nudges',                  -- CHANGE ME: your Vercel address
    headers := jsonb_build_object(
      'Authorization', 'Bearer YOUR-CRON-SECRET',                      -- CHANGE ME: the CRON_SECRET you set in Vercel
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  );
  $$
);
