-- Timers for the new backend. They call two existing functions and hold no key:
-- the private key lives in Vault under the name hazel_timer_key, pasted there by
-- the owner. Both timers are created paused and switched on separately.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Every morning at 08:00 in South Africa (06:00 UTC).
select cron.schedule('hazel-daily-occasions', '0 6 * * *', $job$
  select net.http_post(
    url := 'https://wktgvbcmcldfcajceyzd.supabase.co/functions/v1/daily-occasion-checker',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'hazel_timer_key')),
    body := '{}'::jsonb, timeout_milliseconds := 60000);
$job$);

-- Every hour, for enquiries nobody has answered in a day.
select cron.schedule('hazel-hourly-enquiries', '5 * * * *', $job$
  select net.http_post(
    url := 'https://wktgvbcmcldfcajceyzd.supabase.co/functions/v1/enquiry-followup-check',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'hazel_timer_key')),
    body := '{}'::jsonb, timeout_milliseconds := 60000);
$job$);

select cron.alter_job(job_id := jobid, active := false) from cron.job where jobname in ('hazel-daily-occasions', 'hazel-hourly-enquiries');
