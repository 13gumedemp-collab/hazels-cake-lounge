-- Two more printed QR codes, and their own report. Additive: no table, column or
-- row is changed. record_visit is the same as in 0029 except that it now also
-- keeps the names of the two new codes instead of filing them as 'Other website'.
--   Cake box sticker  /thanks -> the review form   (?source=box_qr)
--   Party table card  /party  -> My Work           (?source=party_qr)
-- The earlier codes keep their names: 'Flyer review code' is the review card
-- (/review) and 'QR code' is the See my cakes card (/cakes).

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
      case when p->>'source' in ('Direct', 'Google', 'Bing', 'Instagram', 'Facebook', 'WhatsApp', 'TikTok', 'YouTube', 'Email', 'QR code', 'Flyer review code', 'Cake box sticker', 'Party table card', 'Other website') then p->>'source' else 'Other website' end,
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
    values ('Flyer review code', 1), ('QR code', 2), ('Cake box sticker', 3), ('Party table card', 4)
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
