-- Admin password reset (Melissa, Dec 7). One admin password, stored as an scrypt hash; reset links stored as SHA-256 of the token.
-- Server only: RLS on, no policies, so only the service role reaches these tables.
create table if not exists public.admin_password (
  id int primary key default 1 check (id = 1),
  hash text not null,
  version int not null default 1,
  updated_at timestamptz not null default now()
);
create table if not exists public.admin_resets (
  token_hash text primary key check (char_length(token_hash) = 64),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
alter table public.admin_password enable row level security;
alter table public.admin_resets enable row level security;

-- Spend a reset link once, atomically: 'ok', 'used', 'expired' or 'unknown'.
create or replace function public.use_admin_reset(p_hash text, p_now timestamptz) returns text
language plpgsql security definer set search_path = public as $$
declare r admin_resets;
begin
  select * into r from admin_resets where token_hash = p_hash for update;
  if not found then return 'unknown'; end if;
  if r.used_at is not null then return 'used'; end if;
  if r.expires_at <= p_now then return 'expired'; end if;
  update admin_resets set used_at = p_now where token_hash = p_hash;
  return 'ok';
end $$;

-- Set the password and raise its version (which ends every older admin session).
create or replace function public.set_admin_password(p_hash text, p_now timestamptz) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into admin_password (id, hash, version, updated_at) values (1, p_hash, 1, p_now)
  on conflict (id) do update set hash = excluded.hash, version = admin_password.version + 1, updated_at = excluded.updated_at;
end $$;
revoke all on function public.use_admin_reset(text, timestamptz) from public, anon, authenticated;
revoke all on function public.set_admin_password(text, timestamptz) from public, anon, authenticated;
