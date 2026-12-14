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
