-- Invoices created by staff in the Command Centre. Additive only: no existing
-- table, policy or row is changed. Invoices are kept for the record, so staff
-- can void one but nothing here allows deleting one.
create table if not exists public.invoices (
  id                uuid primary key default gen_random_uuid(),
  sequence          bigint generated always as identity unique,
  request_id        uuid not null unique, -- stops a double click making two invoices
  order_id          uuid references public.orders(id) on delete set null,
  status            text not null default 'issued' check (status in ('issued', 'void')),
  bill_to_name      text not null check (char_length(bill_to_name) between 1 and 120),
  bill_to_email     text not null default '',
  bill_to_phone     text not null default '',
  bill_to_address   text not null default '',
  issue_date        date not null,
  due_date          date check (due_date is null or due_date >= issue_date),
  items             jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 20),
  seller            jsonb not null default '{}'::jsonb, -- business details as they were on the day
  vat_rate          numeric(5,2) not null default 0 check (vat_rate between 0 and 100),
  subtotal_cents    bigint not null check (subtotal_cents > 0),
  discount_cents    bigint not null default 0 check (discount_cents between 0 and subtotal_cents),
  vat_cents         bigint not null default 0 check (vat_cents >= 0),
  total_cents       bigint not null check (total_cents = subtotal_cents - discount_cents + vat_cents),
  amount_paid_cents bigint not null default 0 check (amount_paid_cents between 0 and total_cents),
  notes             text not null default '' check (char_length(notes) <= 600),
  created_at        timestamptz not null default now(),
  voided_at         timestamptz
);

create index if not exists idx_invoices_created_at on public.invoices (created_at desc);
create index if not exists idx_invoices_order_id on public.invoices (order_id);

alter table public.invoices enable row level security;
revoke all privileges on public.invoices from public, anon, authenticated, service_role;
grant select, insert, update on public.invoices to service_role;
