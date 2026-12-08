-- $75 checkout and invite approvals (Melissa, Dec 8). NOT APPLIED: Melissa approves before it runs.
-- 1. invites.pay_exempt: true means the code skips payment (partner, comp, re-run).
--    Every code that exists today is marked exempt: those people were invited before there was a fee.
alter table public.invites add column if not exists pay_exempt boolean not null default false;
update public.invites set pay_exempt = true where pay_exempt = false;

-- 2. One row per paid Stripe Checkout Session. The webhook and the return page both write it; the session id keeps it to one row.
create table if not exists public.payments (
  session_id text primary key check (session_id ~ '^cs_(test|live)_'),
  code text not null references public.invites(code),
  amount integer not null check (amount >= 0),
  currency text not null default 'usd',
  status text not null check (status in ('paid', 'refunded')),
  email text check (email is null or char_length(email) <= 200),
  name text check (name is null or char_length(name) <= 200),
  livemode boolean not null default false,
  paid_at timestamptz not null default now()
);
create index if not exists payments_code on public.payments (code) where status = 'paid';
alter table public.payments enable row level security;
revoke all on public.payments from anon, authenticated;

-- 3. Invite requests: which code an approval sent, and when.
alter table public.waitlist
  add column if not exists approved_code text references public.invites(code),
  add column if not exists approved_at timestamptz;

-- 4. Reaching the map: new codes keep pay_exempt (a partner's hop-1 codes skip payment too). Same function otherwise.
create or replace function complete_run(p_run uuid, p_code text, p_now timestamptz, p_person jsonb, p_invites jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare n int; is_dev boolean;
begin
  if exists (select 1 from invites i join jsonb_array_elements(p_invites) j on i.code = j->>'code') then
    return 'collision';
  end if;
  select dev into is_dev from invites where code = p_code;
  insert into people (id, first_name, email, invited_by, invite_code, show_name, created_at)
    values ((p_person->>'id')::uuid, p_person->>'first_name', p_person->>'email',
            nullif(p_person->>'invited_by', '')::uuid, p_code, false, p_now);
  if coalesce(is_dev, false) = false then
    update invites set spent_at = p_now, spent_by = (p_person->>'id')::uuid
      where code = p_code and spent_at is null and expires_at > p_now;
    get diagnostics n = row_count;
    if n = 0 then
      raise exception 'spent' using errcode = 'P0001';
    end if;
  end if;
  insert into invites (code, owner, issued_at, expires_at, source_partner, partner_hop, session_label, pay_exempt)
    select j->>'code', (p_person->>'id')::uuid, (j->>'issued_at')::timestamptz, (j->>'expires_at')::timestamptz,
           nullif(j->>'source_partner', ''), (j->>'partner_hop')::integer, nullif(j->>'session_label', ''),
           coalesce((j->>'pay_exempt')::boolean, false)
    from jsonb_array_elements(p_invites) j;
  update runs set completed_at = p_now, person_id = (p_person->>'id')::uuid
    where id = p_run and code = p_code;
  return 'ok';
exception
  when unique_violation then return 'collision';
  when raise_exception then if sqlerrm = 'spent' then return 'spent'; end if; raise;
end $$;
revoke all on function complete_run(uuid, text, timestamptz, jsonb, jsonb) from public, anon, authenticated;
