-- BLING FEST — 19–20 Dec at BushPig, stall fees + payments, vendor accounts and shops.

-- Event: new dates and venue. Only touches the row if an admin hasn't already changed it.
alter table events add column if not exists fee_one_day_ugx integer not null default 30000 check (fee_one_day_ugx between 0 and 10000000);
alter table events add column if not exists fee_two_days_ugx integer not null default 60000 check (fee_two_days_ugx between 0 and 10000000);
update events
   set starts_on = '2026-12-19', ends_on = '2026-12-20', venue = coalesce(venue, 'BushPig Hostel and Bar')
 where slug = 'bling-fest-2026' and starts_on = '2026-12-12' and ends_on = '2026-12-13';

-- Site settings the team edits in the dashboard (Mobile Money details etc.). Never secrets.
create table site_settings (
  key         text primary key check (key ~ '^[a-z0-9_]{2,60}$'),
  value       text not null check (char_length(value) <= 2000),
  updated_by  text,
  updated_at  timestamptz not null default now()
);

-- Applications: which days, the fee (always computed by the server), payment tracking.
alter table applications add column days text check (days in ('day1', 'day2', 'both'));
alter table applications add column fee_ugx integer check (fee_ugx between 0 and 10000000);
alter table applications add column payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'paid'));
alter table applications add column paid_amount_ugx integer check (paid_amount_ugx between 0 and 10000000);
alter table applications add column payment_ref text check (payment_ref is null or char_length(payment_ref) between 4 and 80);
alter table applications add column paid_at timestamptz;
alter table applications add column paid_confirmed_by text;
-- A payment can only be recorded with its amount, Mobile Money transaction ID, time and who confirmed it.
alter table applications add constraint applications_paid_complete check (
  payment_status = 'unpaid' or (paid_amount_ugx is not null and payment_ref is not null and paid_at is not null and paid_confirmed_by is not null)
);
create unique index applications_payment_ref_uq on applications (lower(payment_ref)) where payment_ref is not null;

-- Vendor shop extras.
alter table vendors add column logo_url text check (logo_url is null or logo_url ~ '^(https://res\.cloudinary\.com/|/media-uploads/)');
alter table vendors add column logo_key text;

-- Vendor logins: created only after payment is confirmed, via a one-time setup link.
create table vendor_accounts (
  id             uuid primary key default gen_random_uuid(),
  vendor_id      uuid not null unique references vendors(id) on delete cascade,
  email          text not null unique check (email = lower(email) and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  password_hash  text check (password_hash is null or password_hash like '$2%'),
  is_active      boolean not null default true,
  token_version  integer not null default 0,
  failed_logins  integer not null default 0,
  locked_until   timestamptz,
  last_login_at  timestamptz,
  created_by     text not null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create trigger vendor_accounts_touch before update on vendor_accounts for each row execute function touch_updated_at();

-- Setup / reset links. Only a SHA-256 hash of the token is stored; single use; short expiry.
create table account_tokens (
  id          uuid primary key default gen_random_uuid(),
  account_id  uuid not null references vendor_accounts(id) on delete cascade,
  token_hash  text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  purpose     text not null check (purpose in ('setup', 'reset')),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_by  text not null,
  created_at  timestamptz not null default now()
);
create index account_tokens_account_idx on account_tokens (account_id, created_at desc);

-- Products in vendor shops.
create table products (
  id            uuid primary key default gen_random_uuid(),
  vendor_id     uuid not null references vendors(id) on delete cascade,
  title         text not null check (char_length(title) between 2 and 120),
  description   text check (description is null or char_length(description) <= 1000),
  category      text not null check (char_length(category) between 2 and 80),
  price_ugx     integer check (price_ugx is null or price_ugx between 0 and 100000000),  -- null = price on request
  is_published  boolean not null default true,
  hidden_by_admin boolean not null default false,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index products_vendor_idx on products (vendor_id, sort_order, created_at desc);
create index products_public_idx on products (is_published, hidden_by_admin, created_at desc);
create trigger products_touch before update on products for each row execute function touch_updated_at();

create table product_photos (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references products(id) on delete cascade,
  storage      text not null check (storage in ('cloudinary', 'local')),
  storage_key  text not null check (char_length(storage_key) <= 300),
  url          text not null check (url ~ '^(https://res\.cloudinary\.com/|/media-uploads/)'),
  position     smallint not null check (position between 0 and 3),
  created_at   timestamptz not null default now(),
  unique (product_id, position)
);
