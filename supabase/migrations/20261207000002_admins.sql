-- Admin accounts (Melissa, Dec 7): several admins, each with their own email and password, managed in the panel.
-- Replaces the single admin_password row (dropped; it was empty). Server only: RLS on, no policies.
drop function if exists public.set_admin_password(text, timestamptz);
drop function if exists public.use_admin_reset(text, timestamptz);
drop table if exists public.admin_password;
drop table if exists public.admin_resets;

create table public.admins (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(btrim(email)) and char_length(email) between 3 and 200),
  name text check (name is null or char_length(name) between 1 and 80),
  password_hash text,
  version int not null default 1,
  added_by uuid references public.admins(id),
  created_at timestamptz not null default now(),
  password_set_at timestamptz,
  removed_at timestamptz
);
-- One active account per address; a removed admin can be added again.
create unique index admins_active_email on public.admins(email) where removed_at is null;

create table public.admin_resets (
  token_hash text primary key check (char_length(token_hash) = 64),
  admin_id uuid not null references public.admins(id),
  purpose text not null check (purpose in ('reset', 'invite')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
alter table public.admins enable row level security;
alter table public.admin_resets enable row level security;
revoke all on public.admins, public.admin_resets from anon, authenticated;

-- Spend a link once and set that admin's password, atomically: 'ok', 'used', 'expired' or 'unknown'.
-- Raising the version ends that admin's older sessions.
create or replace function public.use_admin_link(p_hash text, p_password_hash text, p_now timestamptz) returns text
language plpgsql security definer set search_path = public as $$
declare r admin_resets; a admins;
begin
  select * into r from admin_resets where token_hash = p_hash for update;
  if not found then return 'unknown'; end if;
  select * into a from admins where id = r.admin_id and removed_at is null for update;
  if not found then return 'unknown'; end if;
  if r.used_at is not null then return 'used'; end if;
  if r.expires_at <= p_now then return 'expired'; end if;
  update admin_resets set used_at = p_now where token_hash = p_hash;
  update admins set password_hash = p_password_hash, version = version + 1, password_set_at = p_now where id = a.id;
  return 'ok';
end $$;
revoke all on function public.use_admin_link(text, text, timestamptz) from public, anon, authenticated;

-- Who issued a code from the admin panel (an admin's email); null from a script or ADMIN_SECRET.
alter table public.invites add column if not exists issued_by text check (issued_by is null or char_length(issued_by) <= 200);
