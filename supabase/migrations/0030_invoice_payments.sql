-- When an invoice was paid. Additive only: two empty columns, no row is changed.
-- paid_on is the day staff say the rest was paid. paid_before_cents is what had
-- been paid before that, so marking it as paid can be undone exactly.
alter table public.invoices add column if not exists paid_on date;
alter table public.invoices add column if not exists paid_before_cents bigint;
alter table public.invoices drop constraint if exists invoices_paid_before_check;
alter table public.invoices add constraint invoices_paid_before_check
  check (paid_before_cents is null or paid_before_cents between 0 and total_cents);
