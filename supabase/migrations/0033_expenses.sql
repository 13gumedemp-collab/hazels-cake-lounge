-- Hazel's own spending, ingredient prices, recipes and cake costs, so the
-- Command Centre can show what a cake costs to make and what each order earns.
-- Additive only: no existing table, column, policy or row is changed. Only the
-- Command Centre (the service role) can read or change any of it.

-- What Hazel buys, by the pack she buys it in. Amounts are kept in grams,
-- millilitres or single items, so recipes can be costed exactly.
create table if not exists public.ingredients (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null check (char_length(name) between 1 and 80),
  unit                text not null check (unit in ('g', 'ml', 'each')),
  pack_size           numeric(12,2) not null check (pack_size > 0 and pack_size <= 1000000),
  pack_price_cents    bigint not null check (pack_price_cents between 0 and 100000000),
  previous_unit_cents numeric(16,6) check (previous_unit_cents is null or previous_unit_cents >= 0), -- before the last price change
  price_changed_on    date,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create unique index if not exists idx_ingredients_name on public.ingredients (lower(name));

-- A recipe is a building block, such as "Chocolate sponge, 20 cm" or "Buttercream".
-- items: [{ "ingredient_id": uuid, "amount": number }], amount in the ingredient's unit.
create table if not exists public.recipes (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 100),
  items      jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 60),
  minutes    integer not null default 0 check (minutes between 0 and 6000), -- Hazel's time to make it
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists idx_recipes_name on public.recipes (lower(name));

-- A worked-out cake: recipes and extras, Hazel's extra time, and what it came to.
-- parts: [{ "recipe_id": uuid, "times": number }] or [{ "ingredient_id": uuid, "amount": number }].
create table if not exists public.cake_costs (
  id                uuid primary key default gen_random_uuid(),
  name              text not null check (char_length(name) between 1 and 100),
  parts             jsonb not null check (jsonb_typeof(parts) = 'array' and jsonb_array_length(parts) between 1 and 40),
  extra_minutes     integer not null default 0 check (extra_minutes between 0 and 6000),
  price_item        text check (price_item is null or char_length(price_item) <= 120), -- the Price Guide entry it matches
  order_id          uuid references public.orders(id) on delete set null,
  cost_cents        bigint not null default 0 check (cost_cents >= 0),       -- as worked out when saved
  suggested_cents   bigint not null default 0 check (suggested_cents >= 0),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists idx_cake_costs_order on public.cake_costs (order_id);

-- Money spent. A slip photo is kept in the private expense-receipts bucket.
create table if not exists public.expenses (
  id            uuid primary key default gen_random_uuid(),
  spent_on      date not null,
  amount_cents  bigint not null check (amount_cents between 1 and 100000000),
  category      text not null check (category in ('ingredients', 'packaging', 'decorations', 'equipment', 'delivery', 'other')),
  note          text not null default '' check (char_length(note) <= 200),
  ingredient_id uuid references public.ingredients(id) on delete set null,
  packs         numeric(10,2) check (packs is null or (packs > 0 and packs <= 10000)),
  order_id      uuid references public.orders(id) on delete set null,
  receipt_path  text check (receipt_path is null or receipt_path ~ '^[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'),
  created_at    timestamptz not null default now()
);
create index if not exists idx_expenses_spent_on on public.expenses (spent_on);
create index if not exists idx_expenses_order on public.expenses (order_id);

alter table public.ingredients enable row level security;
alter table public.recipes enable row level security;
alter table public.cake_costs enable row level security;
alter table public.expenses enable row level security;
revoke all privileges on public.ingredients, public.recipes, public.cake_costs, public.expenses from public, anon, authenticated;
grant select, insert, update, delete on public.ingredients, public.recipes, public.cake_costs, public.expenses to service_role;

-- Slip photos: private, five megabytes at most, read only through short-lived links.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('expense-receipts', 'expense-receipts', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;
