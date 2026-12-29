-- Website figures count people only. Left out: visits with no known source where nothing
-- was pressed and either no time was spent, or three or more began in the same second on
-- the same page and kind of device (robots). Every row is kept; only the report changes,
-- and it says how many it left out. To go back, run site_report from 0029 again.

create or replace function public.site_report(p_from date, p_to date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with starts as (
    select s.visit, min(s.started_at) as at, min(s.source) as source, sum(s.seconds) as seconds,
      (array_agg(s.page order by s.started_at, s.id))[1] as page, min(s.device) as device,
      exists (select 1 from public.site_clicks k join public.site_views w on w.id = k.view where w.visit = s.visit) as pressed
    from public.site_views s
    where s.visit in (select visit from public.site_views where day between p_from and p_to)
    group by s.visit
  ), alike as (
    select *, count(*) over (partition by date_trunc('second', at), page, device) as same from starts
  ), empty as (
    select visit from alike where source = 'Direct' and not pressed and (seconds = 0 or same >= 3)
  ), v as (
    select *, row_number() over (partition by visit order by started_at desc, id) as from_end,
      row_number() over (partition by visit order by started_at, id) as from_start
    from public.site_views where day between p_from and p_to and visit not in (select visit from empty)
  ), c as (
    select c.target, c.view, v.visit from public.site_clicks c join v on v.id = c.view
  ), per_visit as (
    select visit, count(*) pages, sum(seconds) seconds, bool_or(came_back) back, bool_or(signed_in) inside,
      min(source) filter (where from_start = 1) source, min(device) device
    from v group by visit
  )
  select jsonb_build_object(
    'visitors', (select count(*) from v where first_today),
    'visits', (select count(*) from per_visit),
    'views', (select count(*) from v),
    'seconds', (select coalesce(sum(seconds), 0) from v),
    'one_page', (select count(*) from per_visit where pages = 1),
    'returning', (select count(*) from per_visit where back),
    'signed_in', (select count(*) from per_visit where inside),
    'days', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'visitors', visitors, 'visits', visits, 'views', views, 'seconds', seconds) order by day) from (
      select day, count(*) filter (where first_today) visitors, count(distinct visit) visits, count(*) views, sum(seconds) seconds from v group by day) d), '[]'),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('page', page, 'views', views, 'seconds', seconds, 'leaves', leaves, 'starts', starts) order by views desc, page) from (
      select page, count(*) views, sum(seconds) seconds, count(*) filter (where from_end = 1) leaves, count(*) filter (where from_start = 1) starts from v group by page) p), '[]'),
    'sources', coalesce((select jsonb_agg(jsonb_build_object('name', source, 'visits', n) order by n desc, source) from (select source, count(*) n from per_visit group by source) s), '[]'),
    'devices', coalesce((select jsonb_agg(jsonb_build_object('name', device, 'visits', n) order by n desc, device) from (select device, count(*) n from per_visit group by device) s), '[]'),
    'clicks', coalesce((select jsonb_agg(jsonb_build_object('target', target, 'clicks', n, 'visits', m) order by n desc, target) from (select target, count(*) n, count(distinct visit) m from c group by target order by 2 desc limit 60) s), '[]'),
    'hours', coalesce((select jsonb_agg(jsonb_build_object('hour', h, 'views', n) order by h) from (select extract(hour from started_at at time zone 'Africa/Johannesburg')::int as h, count(*) n from v group by 1) s), '[]'),
    'left_out', (select count(*) from empty),
    'since', (select min(day) from public.site_views)
  );
$$;
revoke all on function public.site_report(date, date) from public, anon, authenticated;
grant execute on function public.site_report(date, date) to service_role;
