-- Partner attribution (R5 addition, Melissa, Dec 6, 2026).
-- A lead who comes in on a partner's code belongs to that partner. The tag follows one
-- referral hop, then stops. Stored only: nothing here reaches a participant.
-- Additive: ordinary invites keep all three new fields null, so the old app keeps working.

create table if not exists partners (
  slug text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  name text not null check (char_length(name) between 1 and 120),
  created_at timestamptz not null default now()
);
alter table partners enable row level security;
revoke all on partners from anon, authenticated;

alter table invites add column if not exists source_partner text references partners(slug);
alter table invites add column if not exists partner_hop integer;
alter table invites add column if not exists session_label text check (session_label is null or char_length(session_label) between 1 and 80);
-- Ordinary: all three null. Tagged: a partner, hop 0 or 1.
alter table invites drop constraint if exists invites_partner_tag;
alter table invites add constraint invites_partner_tag check (
  (source_partner is null and partner_hop is null and session_label is null)
  or (source_partner is not null and partner_hop in (0, 1))
);
create index if not exists invites_source_partner on invites(source_partner) where source_partner is not null;

alter table leads add column if not exists source_partner text references partners(slug);

-- Same as 20261206000002, plus the three partner fields on the new codes (the app computes them).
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
  insert into invites (code, owner, issued_at, expires_at, source_partner, partner_hop, session_label)
    select j->>'code', (p_person->>'id')::uuid, (j->>'issued_at')::timestamptz, (j->>'expires_at')::timestamptz,
           nullif(j->>'source_partner', ''), (j->>'partner_hop')::integer, nullif(j->>'session_label', '')
    from jsonb_array_elements(p_invites) j;
  update runs set completed_at = p_now, person_id = (p_person->>'id')::uuid
    where id = p_run and code = p_code;
  return 'ok';
exception
  when unique_violation then return 'collision';
  when raise_exception then if sqlerrm = 'spent' then return 'spent'; end if; raise;
end $$;
revoke all on function complete_run(uuid, text, timestamptz, jsonb, jsonb) from public, anon, authenticated;
