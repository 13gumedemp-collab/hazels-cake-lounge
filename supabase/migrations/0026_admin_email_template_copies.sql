-- Staff copies are separate from the built-ins used by the email automation.
begin;
create table public.admin_email_template_copies (
  id uuid primary key default gen_random_uuid(),
  template_name text not null unique references public.message_templates(template_name) on delete cascade,
  subject text not null check (char_length(subject) between 1 and 200 and subject !~ '[[:cntrl:]]'),
  body text not null check (char_length(body) between 1 and 10000),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);
alter table public.admin_email_template_copies enable row level security;
revoke all privileges on public.admin_email_template_copies from public, anon, authenticated, service_role;
grant select, insert, update on public.admin_email_template_copies to service_role;
commit;
