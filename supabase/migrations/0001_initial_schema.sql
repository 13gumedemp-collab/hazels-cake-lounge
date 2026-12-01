-- ============================================================================
-- Hazel's Cake Lounge — Part 1: Database schema
-- ----------------------------------------------------------------------------
-- One Supabase database shared by:
--   * the public website (Vite)        -> writes only via edge functions
--   * the admin dashboard (Next.js PWA) -> server-side via service_role key
--
-- Row Level Security is ENABLED on every table. No anon/authenticated policies
-- are granted here, so the tables are locked down by default. All server work
-- (edge functions, the admin app's server layer) uses the service_role key,
-- which bypasses RLS. Realtime read access for the dashboard is handled as a
-- deliberate decision in Part 8, not loosened here.
-- ============================================================================

-- Extensions ----------------------------------------------------------------
create extension if not exists pgcrypto;      -- gen_random_uuid()

-- ============================================================================
-- 1. customers
-- ============================================================================
create table if not exists public.customers (
  id                     uuid primary key default gen_random_uuid(),
  full_name              text not null,
  email                  text not null unique,
  whatsapp_number        text,
  own_birthday           date,
  whatsapp_consent       boolean not null default false,
  whatsapp_consent_date  timestamptz,
  email_consent          boolean not null default true,
  notes                  text,
  created_at             timestamptz not null default now()
);

-- ============================================================================
-- 2. occasions
-- ============================================================================
create table if not exists public.occasions (
  id               uuid primary key default gen_random_uuid(),
  customer_id      uuid not null references public.customers (id) on delete cascade,
  person_name      text not null,
  occasion_type    text not null,
  occasion_date    date not null,
  recurring_yearly boolean not null default true,
  notes            text,
  created_at       timestamptz not null default now()
);

create index if not exists idx_occasions_customer_id on public.occasions (customer_id);
create index if not exists idx_occasions_occasion_date on public.occasions (occasion_date);

-- ============================================================================
-- 3. orders
-- ============================================================================
create table if not exists public.orders (
  id                     uuid primary key default gen_random_uuid(),
  customer_id            uuid references public.customers (id) on delete set null,
  occasion_id            uuid references public.occasions (id) on delete set null,
  cake_flavour           text,
  cake_description       text,
  cake_photo_url         text,
  order_date             date,
  occasion_date          date,
  delivery_or_collection text,
  status                 text not null default 'enquiry',
  deposit_paid           boolean not null default false,
  memory_card_sent       boolean not null default false,
  created_at             timestamptz not null default now()
);

create index if not exists idx_orders_customer_id on public.orders (customer_id);
create index if not exists idx_orders_occasion_id on public.orders (occasion_id);
create index if not exists idx_orders_status on public.orders (status);

-- ============================================================================
-- 4. reminder_log
-- ============================================================================
create table if not exists public.reminder_log (
  id            uuid primary key default gen_random_uuid(),
  occasion_id   uuid references public.occasions (id) on delete set null,
  customer_id   uuid references public.customers (id) on delete set null,
  reminder_type text,
  channel       text,
  sent_at       timestamptz not null default now(),
  status        text not null default 'sent',
  error_message text
);

create index if not exists idx_reminder_log_occasion_id on public.reminder_log (occasion_id);
create index if not exists idx_reminder_log_customer_id on public.reminder_log (customer_id);
create index if not exists idx_reminder_log_sent_at on public.reminder_log (sent_at);
-- Used by daily-occasion-checker to dedupe a reminder per occasion+type+year.
create index if not exists idx_reminder_log_dedupe
  on public.reminder_log (occasion_id, reminder_type, status);

-- ============================================================================
-- 5. message_templates
-- ============================================================================
create table if not exists public.message_templates (
  id            uuid primary key default gen_random_uuid(),
  template_name text unique,
  channel       text,
  subject       text,
  body          text,
  created_at    timestamptz not null default now()
);

-- ============================================================================
-- 6. notifications
-- ============================================================================
create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  type       text,
  message    text,
  read       boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_read on public.notifications (read);
create index if not exists idx_notifications_created_at on public.notifications (created_at desc);

-- ============================================================================
-- Row Level Security — enable on all tables (default deny).
-- service_role (edge functions, admin server layer) bypasses RLS entirely.
-- ============================================================================
alter table public.customers         enable row level security;
alter table public.occasions         enable row level security;
alter table public.orders            enable row level security;
alter table public.reminder_log      enable row level security;
alter table public.message_templates enable row level security;
alter table public.notifications     enable row level security;


-- Repository-owned templates only; no individual or customer records.
insert into public.message_templates (template_name, channel, subject, body) values
('enquiry_acknowledgement', 'email', 'Got it, {{first_name}}. I will be in touch within two days.', '<div style="font-family:Georgia,''Times New Roman'',serif;font-size:16px;line-height:1.7;color:#2a2722;max-width:560px"><p>Hi {{first_name}},</p><p>Thank you for reaching out. I have received your enquiry for {{person_name}}''s {{occasion_type}} on {{occasion_date}} and I will be back to you personally within two days.</p><p>If anything else comes to mind before then, just reply to this email. I read every one.</p>{{#if occasion_book_opted_in}}<p>I have also added {{person_name}}''s {{occasion_type}} to my Occasion Book. This means next year I will reach out before the date so you never have to worry about remembering to order. You are already taken care of.</p>{{/if}}{{#if whatsapp_opted_in}}<p>You have signed up for WhatsApp reminders too. I will send you a personal message before the occasion each year.</p>{{/if}}<p>Speak soon,<br>Hazel</p><p style="color:#9a7b2e">Hazel''s Cake Lounge<br>{{business_phone}}<br>{{business_email}}</p><p style="font-size:12px;color:#999">To unsubscribe from emails reply UNSUBSCRIBE.</p></div>'),
('new_enquiry_alert', 'email', 'New enquiry: {{person_name}}''s {{occasion_type}} on {{occasion_date}}', '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#222;max-width:560px"><p>Hi Hazel,</p><p>A new enquiry has just come in.</p><table cellpadding="4" style="font-size:15px"><tr><td><b>Customer</b></td><td>{{customer_name}}</td></tr><tr><td><b>Email</b></td><td>{{customer_email}}</td></tr><tr><td><b>Phone</b></td><td>{{customer_phone}}</td></tr><tr><td><b>Cake for</b></td><td>{{person_name}}</td></tr><tr><td><b>Relationship</b></td><td>{{relationship}}</td></tr><tr><td><b>Occasion</b></td><td>{{occasion_type}}</td></tr><tr><td><b>Date</b></td><td>{{occasion_date}}</td></tr><tr><td><b>Their idea</b></td><td>{{customer_notes}}</td></tr><tr><td><b>Number of people</b></td><td>{{number_of_people}}</td></tr><tr><td><b>Occasion Book</b></td><td>{{occasion_book_status}}</td></tr><tr><td><b>WhatsApp reminders</b></td><td>{{whatsapp_status}}</td></tr></table><p>View this enquiry in your Command Centre:<br><a href="{{admin_dashboard_url}}">{{admin_dashboard_url}}</a></p><p>You have 24 hours before a follow up reminder is sent to you.</p></div>'),
('hazel_followup_nudge', 'email', 'Reminder: {{customer_name}} has not heard back yet.', '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#222;max-width:560px"><p>Hi Hazel,</p><p>Just a gentle nudge. {{customer_name}} sent an enquiry 24 hours ago for {{person_name}}''s {{occasion_type}} on {{occasion_date}} and is still waiting for a reply.</p><p>View and respond in your Command Centre:<br><a href="{{admin_dashboard_url}}">{{admin_dashboard_url}}</a></p></div>'),
('reminder_one_month', 'email', '{{person_name}}''s {{occasion_type}} is a month away, {{first_name}}.', '<div style="font-family:Georgia,''Times New Roman'',serif;font-size:16px;line-height:1.7;color:#2a2722;max-width:560px"><p>Hi {{first_name}},</p><p>Just a heads up that {{person_name}}''s {{occasion_type}} is coming up in about a month, on {{occasion_date}}.</p>{{#if previous_order}}<p>Last time I baked the {{previous_flavour}} for them. I would love to create something special again this year.</p>{{/if}}<p>My diary fills up quickly so it is worth getting in touch sooner rather than later.</p><p>Reply to this email or enquire here:<br><a href="{{enquiry_url}}">{{enquiry_url}}</a></p><p>Speak soon,<br>Hazel</p></div>'),
('reminder_two_weeks', 'email', 'Two weeks until {{person_name}}''s {{occasion_type}}.', '<div style="font-family:Georgia,''Times New Roman'',serif;font-size:16px;line-height:1.7;color:#2a2722;max-width:560px"><p>Hi {{first_name}},</p><p>{{person_name}}''s {{occasion_type}} is two weeks away on {{occasion_date}}.</p>{{#if previous_order}}<p>You went with the {{previous_flavour}} last time. Would you like something new this year or shall we bring back a favourite?</p>{{/if}}<p>Let me know what you have in mind and I will take care of the rest.</p><p><a href="{{enquiry_url}}">{{enquiry_url}}</a></p><p>Hazel</p></div>'),
('reminder_one_week', 'email', 'One week to go, {{first_name}}.', '<div style="font-family:Georgia,''Times New Roman'',serif;font-size:16px;line-height:1.7;color:#2a2722;max-width:560px"><p>Hi {{first_name}},</p><p>Just one week until {{person_name}}''s {{occasion_type}} on {{occasion_date}}.</p><p>My diary is filling up for that week so let us get your order sorted. I want to make sure {{person_name}} has something truly special.</p><p>Enquire here:<br><a href="{{enquiry_url}}">{{enquiry_url}}</a></p><p>Hazel</p></div>'),
('post_celebration', 'email', 'How did {{person_name}}''s {{occasion_type}} go?', '<div style="font-family:Georgia,''Times New Roman'',serif;font-size:16px;line-height:1.7;color:#2a2722;max-width:560px"><p>Hi {{first_name}},</p><p>I hope {{person_name}}''s {{occasion_type}} was everything it should have been.</p><p>If you have a photo from the celebration I would love to see it. Just reply to this email with anything you want to share.</p>{{#if occasion_book_opted_in}}<p>I have already noted {{person_name}}''s {{occasion_type}} for next year. I will be in touch before the date so you never have to think about it.</p>{{/if}}<p>Thank you for trusting me with your special occasion.</p><p>Hazel</p></div>'),
('birthday_surprise', 'email', 'Happy Birthday, {{first_name}}.', '<div style="font-family:Georgia,''Times New Roman'',serif;font-size:16px;line-height:1.7;color:#2a2722;max-width:560px"><p>Hi {{first_name}},</p><p>Happy Birthday.</p><p>I hope today is as wonderful as you are.</p><p>With love,<br>Hazel</p></div>'),
('memory_card_delivery', 'email', 'Your Cake Memory Card is inside, {{first_name}}.', '<div style="font-family:Georgia,''Times New Roman'',serif;font-size:16px;line-height:1.7;color:#2a2722;max-width:560px"><p>Hi {{first_name}},</p><p>Your Cake Memory Card for {{person_name}}''s {{occasion_type}} is attached to this email.</p><p>It is yours to keep. A small record of a moment worth remembering.</p><p>Thank you for letting me be part of it.</p><p>Hazel</p></div>'),
('circle_followup', 'email', 'Is there anyone else I should know about, {{first_name}}?', '<div style="font-family:Georgia,''Times New Roman'',serif;font-size:16px;line-height:1.7;color:#2a2722;max-width:560px"><p>Hi {{first_name}},</p><p>I loved baking for {{person_name}}''s {{occasion_type}}. It was a pleasure.</p><p>I keep an Occasion Book for every person I bake for. A personal record of every celebration, so I can reach out before each one and make sure no one goes uncelebrated.</p><p>If there are other people in your life worth remembering, a mother, a partner, a best friend, I would love to add them too.</p><p>Just reply to this email with their name, their birthday or occasion, and your relationship to them. I will take care of the rest.</p><p>No forms. No fuss. Just a reply.</p><p>Hazel</p></div>'),
('yearly_summary', 'email', 'Here is what we are celebrating together this year, {{first_name}}.', '<div style="font-family:Georgia,''Times New Roman'',serif;font-size:16px;line-height:1.7;color:#2a2722;max-width:560px"><p>Hi {{first_name}},</p><p>Happy New Year.</p><p>Here are the occasions I am already looking forward to celebrating with you this year:</p><div style="margin:16px 0;padding-left:8px;border-left:3px solid #C9A84C">{{occasion_list}}</div><p>I will be in touch before each one so nothing sneaks up on you.</p><p>Looking forward to baking for you again.</p><p>Hazel</p></div>'),
('invoice', 'email', 'Your invoice from Hazel''s Cake Lounge, {{first_name}}.', '<div style="font-family:Georgia,''Times New Roman'',serif;font-size:16px;line-height:1.7;color:#2a2722;max-width:560px"><p>Hi {{first_name}},</p><p>Your invoice for {{person_name}}''s {{occasion_type}} is attached to this email.</p><p>Once your deposit is received I will confirm your order and get started.</p><p>Any questions, just reply here.</p><p>Hazel</p></div>'),
('callback_request', 'email', 'Callback requested: {{phone}}', '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#222;max-width:560px"><p>Hi Hazel,</p><p>Someone started an enquiry, did not finish, and asked you to call them. Here is what they left:</p><table cellpadding="4" style="font-size:15px"><tr><td><b>Phone</b></td><td>{{phone}}</td></tr><tr><td><b>Name</b></td><td>{{name}}</td></tr><tr><td><b>Cake for</b></td><td>{{occasion_for}}</td></tr><tr><td><b>Occasion</b></td><td>{{occasion_type}}</td></tr><tr><td><b>Date</b></td><td>{{occasion_date}}</td></tr></table><p>Give them a call when you can to help finish the order.</p></div>'),
('circle_member_added', 'email', 'Added to your Occasion Book, {{first_name}}.', '<div style="font-family:Georgia,''Times New Roman'',serif;font-size:16px;line-height:1.7;color:#2a2722;max-width:560px"><p>Hi {{first_name}},</p><p>Lovely, it is safely saved. I have added {{person_name}}''s {{occasion_type}} on {{occasion_date}} to your Occasion Book.</p><p>Here is how it works. I will send you a friendly reminder one month, two weeks and one week before the date. That gives you plenty of time to decide whether you would like a cake.</p><p>Saving the date is completely free. It does not book a cake, and there is nothing to pay.</p><p>You can change or remove the date from your account whenever you like. You are also very welcome to reply to this email and I will be happy to help.</p><p>Warmly,<br>Hazel</p></div>')
on conflict (template_name) do nothing;
