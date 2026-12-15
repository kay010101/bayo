-- بايو: schema for the multi-store platform (one database, every row tagged with store_id)
create extension if not exists pgcrypto;

create table if not exists stores (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  tagline text default '',
  logo_image_id uuid,
  cover_image_id uuid,
  theme text not null default 'soft',
  accent text not null default '#111111',
  whatsapp text not null default '',
  instagram text not null default '',
  cod_enabled boolean not null default true,
  wayl_enabled boolean not null default false,
  wayl_env text not null default 'test',
  wayl_token_enc text,
  wayl_webhook_secret text not null default encode(gen_random_bytes(24), 'hex'),
  plan text not null default 'trial',
  trial_ends_at timestamptz not null default now() + interval '14 days',
  created_at timestamptz not null default now()
);

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores(id) on delete cascade,
  name text not null,
  phone text unique not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists images (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores(id) on delete cascade,
  data bytea not null,
  mime text not null default 'image/webp',
  width int,
  height int,
  created_at timestamptz not null default now()
);

create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores(id) on delete cascade,
  name text not null,
  description text not null default '',
  price int not null check (price >= 0),
  compare_price int,
  category text not null default '',
  options jsonb not null default '[]',
  images uuid[] not null default '{}',
  is_visible boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists products_store_idx on products(store_id, is_visible, sort);

create table if not exists delivery_zones (
  store_id uuid not null references stores(id) on delete cascade,
  governorate text not null,
  fee int not null default 5000,
  enabled boolean not null default true,
  primary key (store_id, governorate)
);

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores(id) on delete cascade,
  ref text unique not null,
  customer_name text not null,
  phone text not null,
  governorate text not null,
  address text not null,
  note text not null default '',
  items jsonb not null,
  subtotal int not null,
  delivery_fee int not null,
  total int not null,
  payment_method text not null check (payment_method in ('cod','wayl')),
  payment_status text not null default 'unpaid',
  status text not null default 'new',
  wayl_url text,
  created_at timestamptz not null default now()
);
create index if not exists orders_store_idx on orders(store_id, created_at desc);

-- ---------------------------------------------------------------------------------
-- Platform admin (لوحة الأدمن)
-- ---------------------------------------------------------------------------------
alter table stores add column if not exists status text not null default 'active';      -- active | suspended
alter table stores add column if not exists suspended_reason text not null default '';
alter table stores add column if not exists plan_ends_at timestamptz;                    -- paid plans: paid until
alter table stores add column if not exists admin_note text not null default '';

create table if not exists admins (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text unique not null,
  password_hash text not null,
  last_login_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists subscription_payments (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores(id) on delete cascade,
  plan text not null,
  months int not null check (months > 0),
  amount int not null check (amount >= 0),
  method text not null default 'cash',
  note text not null default '',
  admin_id uuid references admins(id) on delete set null,
  paid_at timestamptz not null default now()
);
create index if not exists sub_payments_idx on subscription_payments(paid_at desc);

create table if not exists admin_audit (
  id bigserial primary key,
  admin_id uuid references admins(id) on delete set null,
  action text not null,
  target_type text not null default '',
  target_id text not null default '',
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_idx on admin_audit(created_at desc);

create table if not exists platform_settings (
  key text primary key,
  value jsonb not null
);
insert into platform_settings (key, value) values
  ('signups_open', 'true'),
  ('trial_days', '14'),
  ('price_basic', '15000'),
  ('price_pro', '30000'),
  ('support_whatsapp', '""'),
  ('announcement', '{"text":"","active":false}')
on conflict (key) do nothing;

-- Languages and dark mode per store
alter table stores add column if not exists languages text[] not null default '{ar}';
alter table stores add column if not exists default_lang text not null default 'ar';
alter table stores add column if not exists allow_dark boolean not null default true;

-- Rate-limit lookups (orders per phone per store, uploads per store)
create index if not exists orders_phone_idx on orders(store_id, phone, created_at desc);
create index if not exists images_store_idx on images(store_id, created_at desc);
create index if not exists admin_audit_action_idx on admin_audit(action, target_id, created_at desc);

-- Resized copies of images for phones (generated once per width, on first request)
create table if not exists image_variants (
  image_id uuid not null references images(id) on delete cascade,
  w int not null,
  data bytea not null,
  primary key (image_id, w)
);

-- ---------------------------------------------------------------------------------
-- Wave 3: stock, coupons, fake-order blocklist, order timeline, Telegram alerts
-- ---------------------------------------------------------------------------------
alter table products add column if not exists stock int;                    -- null = not tracked (unlimited)
alter table orders add column if not exists discount int not null default 0;
alter table orders add column if not exists coupon_code text;
alter table orders add column if not exists flagged boolean not null default false;   -- merchant marked it fake
alter table orders add column if not exists landmark text not null default '';        -- أقرب نقطة دالة
alter table stores add column if not exists telegram_chat_id text;
alter table stores add column if not exists telegram_link_code text;

create table if not exists coupons (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores(id) on delete cascade,
  code text not null,
  kind text not null check (kind in ('percent', 'fixed')),
  value int not null check (value > 0),
  min_subtotal int not null default 0,
  max_uses int,
  used int not null default 0,
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (store_id, code)
);

create table if not exists blocked_phones (
  store_id uuid not null references stores(id) on delete cascade,
  phone text not null,
  reason text not null default '',
  created_at timestamptz not null default now(),
  primary key (store_id, phone)
);

create table if not exists order_events (
  id bigserial primary key,
  order_id uuid not null references orders(id) on delete cascade,
  status text not null,
  created_at timestamptz not null default now()
);
create index if not exists order_events_idx on order_events(order_id, created_at);

-- Every status change (and the first "new") lands in the timeline automatically.
create or replace function log_order_status() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into order_events (order_id, status) values (new.id, new.status);
  end if;
  return new;
end $$;
drop trigger if exists orders_status_log on orders;
create trigger orders_status_log after insert or update of status on orders
  for each row execute function log_order_status();

-- Cancelling an order puts its stock back; un-cancelling takes it out again (tracked products only).
create or replace function orders_restock() returns trigger language plpgsql as $$
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    update products p set stock = least(100000, p.stock + x.qty)
    from (select (i->>'productId')::uuid as id, sum((i->>'qty')::int) as qty
          from jsonb_array_elements(new.items) i group by 1) x
    where p.id = x.id and p.store_id = new.store_id and p.stock is not null;
  elsif old.status = 'cancelled' and new.status <> 'cancelled' then
    update products p set stock = greatest(0, p.stock - x.qty)
    from (select (i->>'productId')::uuid as id, sum((i->>'qty')::int) as qty
          from jsonb_array_elements(new.items) i group by 1) x
    where p.id = x.id and p.store_id = new.store_id and p.stock is not null;
  end if;
  return new;
end $$;
drop trigger if exists orders_restock on orders;
create trigger orders_restock after update of status on orders
  for each row when (old.status is distinct from new.status) execute function orders_restock();

-- ---------------------------------------------------------------------------------
-- Wave 4: bank/wallet transfer with receipt, ad pixels, storefront analytics
-- ---------------------------------------------------------------------------------
alter table orders drop constraint if exists orders_payment_method_check;
alter table orders add constraint orders_payment_method_check check (payment_method in ('cod', 'wayl', 'transfer'));
alter table orders add column if not exists receipt_image_id uuid references images(id) on delete set null;
alter table stores add column if not exists transfer_enabled boolean not null default false;
-- [{ kind: "zaincash"|"fib"|"qi"|"asiahawala"|"bank", name: "...", number: "..." }]
alter table stores add column if not exists transfer_accounts jsonb not null default '[]';
alter table stores add column if not exists meta_pixel_id text not null default '';
alter table stores add column if not exists tiktok_pixel_id text not null default '';
alter table stores add column if not exists onboarded boolean not null default false;

-- Daily counters, one row per store/day/product (product null = store pages). No personal data.
create table if not exists store_stats (
  store_id uuid not null references stores(id) on delete cascade,
  day date not null,
  product_id uuid,
  views int not null default 0,
  carts int not null default 0
);
create unique index if not exists store_stats_key on store_stats(store_id, day, coalesce(product_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index if not exists orders_receipt_idx on orders(receipt_image_id) where receipt_image_id is not null;

-- ---------------------------------------------------------------------------------
-- Wave 5: self-serve subscriptions, Pro perks (staff), reviews, couriers, push, AI, drafts
-- ---------------------------------------------------------------------------------
alter table users add column if not exists role text not null default 'owner';            -- owner | staff
alter table products add column if not exists is_draft boolean not null default false;      -- bulk-upload drafts (hidden until completed)

-- A merchant paying Bayo for their subscription (Wayl online, or transfer + receipt confirmed by an admin)
create table if not exists subscription_requests (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores(id) on delete cascade,
  plan text not null check (plan in ('basic', 'pro')),
  months int not null check (months between 1 and 12),
  amount int not null check (amount >= 0),
  method text not null check (method in ('wayl', 'transfer')),
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'rejected', 'cancelled')),
  wayl_ref text unique,
  wayl_url text,
  receipt_image_id uuid references images(id) on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists sub_requests_idx on subscription_requests(status, created_at desc);

create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  order_id uuid not null references orders(id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  body text not null default '',
  image_id uuid references images(id) on delete set null,
  author text not null default '',
  status text not null default 'pending' check (status in ('pending', 'published', 'hidden')),
  created_at timestamptz not null default now(),
  unique (order_id, product_id)
);
create index if not exists reviews_product_idx on reviews(product_id, status, created_at desc);

create table if not exists couriers (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores(id) on delete cascade,
  name text not null,
  phone text not null default '',
  token text unique not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table orders add column if not exists courier_id uuid references couriers(id) on delete set null;
alter table orders add column if not exists cash_collected boolean not null default false;

create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  store_id uuid not null references stores(id) on delete cascade,
  endpoint text unique not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create table if not exists ai_usage (
  store_id uuid not null references stores(id) on delete cascade,
  month text not null,                -- 'YYYY-MM'
  count int not null default 0,
  primary key (store_id, month)
);
create index if not exists reviews_store_idx on reviews(store_id, status);

-- Wave 7: store design options + home-page section order (shape: src/lib/store-design.ts, parsed with parseDesign)
alter table stores add column if not exists design jsonb not null default '{}';

-- Fix wave: per-user session epoch. Bumping it signs the user out everywhere ("sign out other devices"); carried in the JWT as ep.
alter table users add column if not exists session_epoch int not null default 0;

-- ---------------------------------------------------------------------------------
-- Fix wave (orders): un-cancelling never oversells; cancelled/fake orders give their coupon use back
-- ---------------------------------------------------------------------------------
-- Cancelling puts stock back. Un-cancelling takes it out again, but only if every tracked product still has enough:
-- otherwise the whole status change is refused with SQLSTATE 'BYSTK' and DETAIL = {"name": "...", "left": n}
-- (the app turns it into "ما يكفي مخزون حتى ترجّع هذا الطلب"). Rows are locked in id order, like reserveStock().
create or replace function orders_restock() returns trigger language plpgsql as $$
declare
  short record;
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    update products p set stock = least(100000, p.stock + x.qty)
    from (select (i->>'productId')::uuid as id, sum((i->>'qty')::int) as qty
          from jsonb_array_elements(new.items) i group by 1) x
    where p.id = x.id and p.store_id = new.store_id and p.stock is not null;
  elsif old.status = 'cancelled' and new.status <> 'cancelled' then
    perform 1 from products p
    where p.store_id = new.store_id and p.stock is not null
      and p.id in (select (i->>'productId')::uuid from jsonb_array_elements(new.items) i)
    order by p.id
    for update;
    select p.name, p.stock into short
    from products p
    join (select (i->>'productId')::uuid as id, sum((i->>'qty')::int) as qty
          from jsonb_array_elements(new.items) i group by 1) x on x.id = p.id
    where p.store_id = new.store_id and p.stock is not null and p.stock < x.qty
    order by p.id
    limit 1;
    if found then
      raise exception 'bayo: not enough stock to restore order %', new.ref
        using errcode = 'BYSTK',
              detail = json_build_object('name', short.name, 'left', greatest(0, short.stock))::text;
    end if;
    update products p set stock = p.stock - x.qty
    from (select (i->>'productId')::uuid as id, sum((i->>'qty')::int) as qty
          from jsonb_array_elements(new.items) i group by 1) x
    where p.id = x.id and p.store_id = new.store_id and p.stock is not null;
  end if;
  return new;
end $$;

-- A cancelled (or fake) order gives its coupon use back; un-cancelling takes it again, even past max_uses
-- (the merchant chose to restore that order). Covers every path that changes orders.status.
create or replace function orders_coupon_uses() returns trigger language plpgsql as $$
begin
  if new.coupon_code is null or new.coupon_code = '' then
    return new;
  end if;
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    update coupons set used = greatest(0, used - 1) where store_id = new.store_id and code = new.coupon_code;
  elsif old.status = 'cancelled' and new.status <> 'cancelled' then
    update coupons set used = used + 1 where store_id = new.store_id and code = new.coupon_code;
  end if;
  return new;
end $$;
drop trigger if exists orders_coupon_uses on orders;
create trigger orders_coupon_uses after update of status on orders
  for each row when (old.status is distinct from new.status) execute function orders_coupon_uses();

-- Fix wave: one-time recount of coupon uses so orders cancelled before the coupon-return trigger give their use back.
-- Guarded by a marker row so it runs once per database (later changes are kept right by orders_coupon_uses()).
create table if not exists schema_marks (k text primary key, at timestamptz not null default now());
do $$
begin
  if not exists (select 1 from schema_marks where k = 'coupon_recount_v1') then
    update coupons c set used = coalesce((
      select count(*) from orders o
      where o.store_id = c.store_id and o.coupon_code = c.code and o.status <> 'cancelled'
    ), 0);
    insert into schema_marks (k) values ('coupon_recount_v1');
  end if;
end $$;

-- Pro features wave: automatic offers (Pro / trial only; checked through planFeatures().autoOffers in the app).
-- kind + params (jsonb, validated by the dashboard action):
--   free_delivery_over {min_subtotal}                      delivery is free when the cart subtotal >= min_subtotal
--   qty_discount       {product_ids|null, min_qty, percent|fixed}  N pieces or more of those products (null = any) get money off
--   bundle             {product_ids[2..4], price|percent}  buying all of them together gets the bundle price
-- starts_at / ends_at are optional; a Basic store keeps its offers here but they stop applying.
create table if not exists offers (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores(id) on delete cascade,
  kind text not null check (kind in ('free_delivery_over', 'qty_discount', 'bundle')),
  active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  params jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists offers_store_idx on offers (store_id, active);
-- The offers an order got, as applied at checkout: [{id, kind, params, label, amount}] (amount in IQD; for free
-- delivery it is the fee that was waived, so orders.delivery_fee is then 0). orders.discount = offers + coupon.
alter table orders add column if not exists offers jsonb not null default '[]';
-- "You may also like" suggestions on the cart and product pages (Pro).
alter table stores add column if not exists upsell_enabled boolean not null default true;

-- Pro features wave: abandoned checkouts (WhatsApp recovery on /dashboard/carts; Pro / trial only in the dashboard,
-- Basic stores see their count and value as a teaser). The checkout posts the phone (once valid), name, governorate
-- and cart lines to /api/s/<slug>/checkout-draft: one open draft per (store, phone), upserted. `token` is the
-- unguessable id in the "refill my cart" link (/s/<slug>/cart?restore=<token>). Drafts are deleted after 30 days.
create table if not exists checkout_drafts (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores(id) on delete cascade,
  phone text not null,
  name text not null default '',
  governorate text not null default '',
  -- [{productId, name, price, qty, choices}] as the store sold them when captured (names/prices from the database).
  items jsonb not null default '[]',
  subtotal int not null default 0,
  locale text not null default 'ar',
  token text not null default replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Cascade (not set null): a deleted order must not turn a recovered draft back into a second open one.
  recovered_order_id uuid references orders(id) on delete cascade,
  contacted_at timestamptz
);
create unique index if not exists checkout_drafts_open_key on checkout_drafts (store_id, phone) where recovered_order_id is null;
create unique index if not exists checkout_drafts_token_key on checkout_drafts (token);
create index if not exists checkout_drafts_store_idx on checkout_drafts (store_id, updated_at desc);
create index if not exists checkout_drafts_age_idx on checkout_drafts (updated_at);

-- An order with that phone on that store settles its open draft: if the draft started 30+ minutes before the order
-- (it was abandoned) or the merchant had messaged the customer, it is marked recovered; otherwise it was just the same
-- visit's checkout going through, so it is deleted. Runs in the order's own insert; the order API needs no change.
create or replace function orders_settle_checkout_draft() returns trigger language plpgsql as $$
begin
  update checkout_drafts set recovered_order_id = new.id
   where store_id = new.store_id and phone = new.phone and recovered_order_id is null
     and (contacted_at is not null or created_at < new.created_at - interval '30 minutes');
  delete from checkout_drafts
   where store_id = new.store_id and phone = new.phone and recovered_order_id is null;
  return null;
end $$;
drop trigger if exists orders_settle_checkout_draft on orders;
create trigger orders_settle_checkout_draft after insert on orders
  for each row execute function orders_settle_checkout_draft();

-- Pro: the merchant's own domain (e.g. www.mystore.com). Stored lowercased, without scheme/path; the merchant picks the
-- www host or the apex. domain_status: pending_dns (saved, DNS not pointing to us yet) → verifying (DNS is right, waiting
-- for the Netlify domain alias: an admin adds it by hand when NETLIFY_API_TOKEN/NETLIFY_SITE_ID are missing) → active
-- (served by src/proxy.ts) | error (domain_error says why). domain_checked_at also rate-limits the "check" button.
alter table stores add column if not exists custom_domain text;
alter table stores add column if not exists domain_status text;
alter table stores add column if not exists domain_checked_at timestamptz;
alter table stores add column if not exists domain_error text;
create unique index if not exists stores_custom_domain_key on stores (custom_domain) where custom_domain is not null;
do $$ begin
  alter table stores add constraint stores_domain_status_check
    check (domain_status is null or domain_status in ('pending_dns', 'verifying', 'active', 'error'));
exception when duplicate_object then null;
end $$;

-- ---------------------------------------------------------------------------------
-- Pro wave: profit report (cost prices) + traffic sources
-- ---------------------------------------------------------------------------------
-- What the merchant paid for one unit (IQD). Never shown to customers; null = not entered.
alter table products add column if not exists cost_price int check (cost_price is null or cost_price >= 0);
-- Unit costs at order time, {"<productId>": cost}, filled by orders_snapshot_costs() so later cost edits don't rewrite
-- history. Kept out of items: the items JSON is compared for duplicate orders and read by customer-facing pages.
-- null = order placed before cost tracking.
alter table orders add column if not exists costs jsonb;
-- First-touch traffic source of the visit that placed the order: "<bucket>" or "<bucket>:<ref tag>"
-- (bucket: instagram|tiktok|facebook|whatsapp|google|direct|other). Set by /api/s/[slug]/hit; null = unknown.
alter table orders add column if not exists source text;

create or replace function orders_snapshot_costs() returns trigger language plpgsql as $$
begin
  if new.costs is not null or jsonb_typeof(new.items) is distinct from 'array' then
    return new;
  end if;
  select coalesce(jsonb_object_agg(p.id::text, p.cost_price), '{}'::jsonb) into new.costs
  from products p
  where p.store_id = new.store_id and p.cost_price is not null
    and p.id::text in (select i->>'productId' from jsonb_array_elements(new.items) i);
  return new;
end $$;
drop trigger if exists orders_snapshot_costs on orders;
create trigger orders_snapshot_costs before insert on orders for each row execute function orders_snapshot_costs();

-- Daily store visits per traffic source (same visits as store_stats product_id null, split by where they came from).
create table if not exists store_sources (
  store_id uuid not null references stores(id) on delete cascade,
  day date not null,
  source text not null,
  visits int not null default 0,
  primary key (store_id, day, source)
);
