-- Keep conversation identity unchanged. Existing messages keep an unknown
-- source rather than claiming they were automated when they may be manual.
alter table public.email_messages
  add column if not exists source text
  check (source is null or source in ('manual', 'automated'));

create index if not exists idx_email_messages_workflow_latest
  on public.email_messages (thread_id, created_at desc, id desc)
;

create or replace view public.email_thread_queue
with (security_invoker = true) as
select t.id,
  case
    when t.status = 'closed' then 'done'
    when latest.direction = 'inbound' then 'needs_reply'
    when latest.direction = 'outbound' and latest.status in ('sent', 'delivered', 'delivery_delayed') then 'waiting'
    else 'needs_reply'
  end as queue
from public.email_threads t
left join lateral (
  select m.direction, m.status
  from public.email_messages m
  where m.thread_id = t.id
  order by m.created_at desc, m.id desc
  limit 1
) latest on true;

revoke all on public.email_thread_queue from public, anon, authenticated;
grant select on public.email_thread_queue to service_role;
