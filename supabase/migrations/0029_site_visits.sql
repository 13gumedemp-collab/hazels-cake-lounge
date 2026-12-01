-- Anonymous website visits for the Command Centre's Analytics page. Additive
-- only: no existing table, policy, function or row is changed.
--
-- Nothing here can name a visitor. There is no name, email address, IP address,
-- account number or advertising code. A visit number is made fresh in each
-- browser tab and forgotten when the tab closes. Rows are removed after two years.

create table if not exists public.site_views (
  id          uuid primary key,
  visit       uuid not null,
  day         date not null default ((now() at time zone 'Africa/Johannesburg')::date),
  started_at  timestamptz not null default now(),
  page        text not null check (page ~ '^/[a-z-]{0,30}$'),
  seconds     integer not null default 0 check (seconds between 0 and 3600),
  source      text not null check (char_length(source) between 1 and 20),
  device      text not null check (device in ('phone', 'tablet', 'computer')),
  first_today boolean not null default false, -- the first page this browser opened that day
  came_back   boolean not null default false, -- this browser had been here on an earlier day
  signed_in   boolean not null default false  -- yes or no, never who
);
create index if not exists idx_site_views_day on public.site_views (day);
create index if not exists idx_site_views_visit on public.site_views (visit);

create table if not exists public.site_clicks (
  id     bigint generated always as identity primary key,
  view   uuid not null references public.site_views(id) on delete cascade,
  day    date not null,
  page   text not null,
  target text not null check (target ~ '^[A-Za-z0-9][A-Za-z0-9 ,:&()+-]{0,59}$')
);
create index if not exists idx_site_clicks_day on public.site_clicks (day);
create index if not exists idx_site_clicks_view on public.site_clicks (view);

-- Stops one connection from flooding the counts. The connection is mixed with a
-- random number that is thrown away after two days, so it cannot be traced back.
create table if not exists public.site_visit_salts (
  day  date primary key,
  salt uuid not null default gen_random_uuid()
);
create table if not exists public.site_visit_limits (
  day         date not null,
  fingerprint text not null,
  hits        integer not null default 1,
  primary key (day, fingerprint)
);

alter table public.site_views enable row level security;
alter table public.site_clicks enable row level security;
alter table public.site_visit_salts enable row level security;
alter table public.site_visit_limits enable row level security;
revoke all privileges on public.site_views, public.site_clicks, public.site_visit_salts, public.site_visit_limits from public, anon, authenticated, service_role;
grant select on public.site_views, public.site_clicks to service_role;

-- The only way in. It checks everything it is given, returns nothing, and never
-- says whether a row was kept.
create or replace function public.record_visit(p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day   date := (now() at time zone 'Africa/Johannesburg')::date;
  v_kind  text := p->>'kind';
  v_uuid  constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
  v_id    uuid;
  v_page  text;
  v_ip    text;
  v_salt  uuid;
  v_print text;
  v_hits  integer;
begin
  if p is null or jsonb_typeof(p) <> 'object' or pg_column_size(p) > 1200
    or v_kind is null or v_kind not in ('view', 'time', 'click') or coalesce(p->>'id', '') !~ v_uuid then
    return;
  end if;
  v_id := (p->>'id')::uuid;

  v_ip := coalesce(
    nullif(current_setting('request.headers', true), '')::jsonb->>'cf-connecting-ip',
    split_part(nullif(current_setting('request.headers', true), '')::jsonb->>'x-forwarded-for', ',', 1), '');
  insert into public.site_visit_salts (day) values (v_day) on conflict (day) do nothing;
  select salt into v_salt from public.site_visit_salts where day = v_day;
  v_print := encode(sha256(convert_to(v_salt::text || '|' || v_ip, 'UTF8')), 'hex');
  insert into public.site_visit_limits as l (day, fingerprint) values (v_day, v_print)
    on conflict (day, fingerprint) do update set hits = l.hits + 1
    returning l.hits into v_hits;
  if v_ip <> '' and v_hits > 6000 then return; end if;

  if v_kind = 'view' then
    v_page := lower(coalesce(p->>'page', ''));
    if v_page not in ('/', '/menu', '/work', '/story', '/occasion-book', '/save-date', '/reviews', '/contact', '/account', '/privacy', '/terms', '/messaging-terms') then
      v_page := '/other';
    end if;
    if coalesce(p->>'visit', '') !~ v_uuid then return; end if;
    -- A ceiling for the whole day, so a flood cannot fill the database.
    if (select count(*) from (select 1 from public.site_views where day = v_day limit 20001) t) > 20000 then return; end if;
    insert into public.site_views (id, visit, day, page, source, device, first_today, came_back, signed_in)
    values (
      v_id, (p->>'visit')::uuid, v_day, v_page,
      case when p->>'source' in ('Direct', 'Google', 'Bing', 'Instagram', 'Facebook', 'WhatsApp', 'TikTok', 'YouTube', 'Email', 'QR code', 'Flyer review code', 'Other website') then p->>'source' else 'Other website' end,
      case when p->>'device' in ('phone', 'tablet', 'computer') then p->>'device' else 'computer' end,
      coalesce(p->>'first_today' = 'true', false), coalesce(p->>'returning' = 'true', false), coalesce(p->>'signed_in' = 'true', false)
    ) on conflict (id) do nothing;
  elsif v_kind = 'time' then
    if coalesce(p->>'seconds', '') !~ '^[0-9]{1,4}$' then return; end if;
    update public.site_views set seconds = least(3600, greatest(seconds, (p->>'seconds')::integer))
    where id = v_id and started_at > now() - interval '12 hours';
  else
    if coalesce(p->>'target', '') !~ '^[A-Za-z0-9][A-Za-z0-9 ,:&()+-]{0,59}$' then return; end if;
    insert into public.site_clicks (view, day, page, target)
    select v.id, v_day, v.page, p->>'target' from public.site_views v
    where v.id = v_id and v.started_at > now() - interval '12 hours'
      and (select count(*) from public.site_clicks c where c.view = v_id) < 80;
  end if;

  if random() < 0.004 then
    delete from public.site_visit_limits where day < v_day - 1;
    delete from public.site_visit_salts where day < v_day - 1;
    delete from public.site_views where day < v_day - 730;
  end if;
exception when others then
  return; -- counting must never be able to disturb the website
end;
$$;
revoke all on function public.record_visit(jsonb) from public;
grant execute on function public.record_visit(jsonb) to anon, authenticated;

-- Totals for a period, for the Command Centre only.
create or replace function public.site_report(p_from date, p_to date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with v as (
    select *, row_number() over (partition by visit order by started_at desc, id) as from_end,
      row_number() over (partition by visit order by started_at, id) as from_start
    from public.site_views where day between p_from and p_to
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
    'since', (select min(day) from public.site_views)
  );
$$;
revoke all on function public.site_report(date, date) from public, anon, authenticated;
grant execute on function public.site_report(date, date) to service_role;
