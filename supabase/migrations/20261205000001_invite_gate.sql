-- Phase 3: invite gate (R5). All access is through Next.js route handlers with the
-- secret key; RLS is on with no policies, and anon/authenticated get nothing.

create table if not exists people (
  id uuid primary key,
  first_name text not null check (char_length(first_name) between 1 and 60),
  email text not null check (char_length(email) between 3 and 200),
  invited_by uuid references people(id),          -- null for Melissa's first batch
  invite_code text not null,                       -- the code they used
  show_name boolean not null default false,        -- their yes on the map screen
  created_at timestamptz not null default now()
);

create table if not exists invites (
  code text primary key check (code ~ '^[ACDEFGHJKLMNPQRTUVWXYZ234679]{6}$'),
  owner uuid references people(id),                -- null for Melissa's first batch
  issued_at timestamptz not null,
  expires_at timestamptz not null,
  spent_at timestamptz,
  spent_by uuid references people(id),
  check (expires_at = issued_at + interval '14 days')
);
create index if not exists invites_owner on invites(owner);

create table if not exists runs (
  id uuid primary key,
  code text not null references invites(code),
  invited_by uuid references people(id),
  started_at timestamptz not null,
  completed_at timestamptz,
  person_id uuid references people(id)
);

create table if not exists waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(email) between 3 and 200),
  created_at timestamptz not null default now()
);

alter table people enable row level security;
alter table invites enable row level security;
alter table runs enable row level security;
alter table waitlist enable row level security;
revoke all on people, invites, runs, waitlist from anon, authenticated;

-- Reaching the map, in one transaction: spend the code (only if unspent), record the
-- person and who invited them, issue their new codes, close the run.
-- Returns 'ok', 'spent' or 'collision' (a new code already exists; the caller redraws).
create or replace function complete_run(p_run uuid, p_code text, p_now timestamptz, p_person jsonb, p_invites jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if exists (select 1 from invites i join jsonb_array_elements(p_invites) j on i.code = j->>'code') then
    return 'collision';
  end if;
  insert into people (id, first_name, email, invited_by, invite_code, show_name, created_at)
    values ((p_person->>'id')::uuid, p_person->>'first_name', p_person->>'email',
            nullif(p_person->>'invited_by', '')::uuid, p_code, false, p_now);
  update invites set spent_at = p_now, spent_by = (p_person->>'id')::uuid
    where code = p_code and spent_at is null and expires_at > p_now;
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'spent' using errcode = 'P0001';
  end if;
  insert into invites (code, owner, issued_at, expires_at)
    select j->>'code', (p_person->>'id')::uuid, (j->>'issued_at')::timestamptz, (j->>'expires_at')::timestamptz
    from jsonb_array_elements(p_invites) j;
  update runs set completed_at = p_now, person_id = (p_person->>'id')::uuid
    where id = p_run and code = p_code;
  return 'ok';
exception
  when unique_violation then return 'collision';
  when raise_exception then if sqlerrm = 'spent' then return 'spent'; end if; raise;
end $$;
revoke all on function complete_run(uuid, text, timestamptz, jsonb, jsonb) from public, anon, authenticated;
