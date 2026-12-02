-- The two printed QR codes in the Command Centre's Analytics. Additive: a new
-- read-only report; no table, column, row or existing function is changed.
-- The website already counts each code under its own name:
--   'Flyer review code'  /review -> the review form   (after a cake is delivered)
--   'QR code'            /cakes  -> the home page     (marketing)

-- Each printed code: how many scans, how many people, what they did next, by day
-- and by page. For the Command Centre only. Nothing in it can name anyone.
create or replace function public.qr_report(p_from date, p_to date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with codes(source, ord) as (
    values ('Flyer review code', 1), ('QR code', 2)
  ), v as (
    select s.* from public.site_views s
    where s.day between p_from and p_to and s.source in (select source from codes)
  ), per_visit as (
    select visit, min(source) as source, min(day) as day, count(*) pages, sum(seconds) seconds,
      bool_or(first_today) first_today, bool_or(came_back) back, min(device) device
    from v group by visit
  ), acts as (
    select p.source, c.target, count(distinct p.visit) visits
    from public.site_clicks c join v on v.id = c.view join per_visit p on p.visit = v.visit
    where c.target in ('Enquiry form opened', 'Enquiry sent', 'Review sent', 'Date saved', 'Call or WhatsApp requested')
    group by p.source, c.target
  ), totals as (
    select source, count(*) scans, count(*) filter (where first_today) people, sum(pages) views, sum(seconds) seconds,
      count(*) filter (where device = 'phone') phones, count(*) filter (where back) back
    from per_visit group by source
  )
  select jsonb_build_object(
    'codes', (select jsonb_agg(jsonb_build_object(
        'source', k.source,
        'scans', coalesce(t.scans, 0), 'people', coalesce(t.people, 0), 'views', coalesce(t.views, 0),
        'seconds', coalesce(t.seconds, 0), 'phones', coalesce(t.phones, 0), 'returning', coalesce(t.back, 0),
        'since', (select min(s.day) from public.site_views s where s.source = k.source),
        'actions', coalesce((select jsonb_object_agg(a.target, a.visits) from acts a where a.source = k.source), '{}'::jsonb)
      ) order by k.ord) from codes k left join totals t on t.source = k.source),
    'days', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'source', source, 'scans', n) order by day, source)
      from (select day, source, count(*) n from per_visit group by day, source) d), '[]'),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('source', source, 'page', page, 'views', n) order by source, n desc, page)
      from (select source, page, count(*) n from v group by source, page) d), '[]')
  );
$$;
revoke all on function public.qr_report(date, date) from public, anon, authenticated;
grant execute on function public.qr_report(date, date) to service_role;
