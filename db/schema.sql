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
