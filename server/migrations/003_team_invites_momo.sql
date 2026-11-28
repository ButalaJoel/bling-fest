-- BLING FEST — team invite links, and Mobile Money details with a name per number.

-- One-time links for team members (owner invites Amazing, Divine, …). Same rules as vendor links:
-- only a SHA-256 hash is stored, single use, short expiry.
create table admin_tokens (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null references admins(id) on delete cascade,
  token_hash  text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  purpose     text not null check (purpose in ('setup', 'reset')),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_by  text not null,
  created_at  timestamptz not null default now()
);
create index admin_tokens_admin_idx on admin_tokens (admin_id, created_at desc);

-- Invited team members have no usable password until they open their link.
alter table admins add column password_set boolean not null default true;

-- Stall fee payment details (editable later in Admin → Payments). Only filled in if not set yet.
insert into site_settings (key, value, updated_by) values
  ('momo_mtn_number', '0763 919 236', 'migration'),
  ('momo_mtn_name', 'Sentuwa Titus Trevor Luwugge', 'migration'),
  ('momo_airtel_number', '0756 369 991', 'migration'),
  ('momo_airtel_name', 'Junior Tobu', 'migration')
on conflict (key) do nothing;
