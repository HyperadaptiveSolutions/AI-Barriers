-- Melissa's demo link (Dec 10). A demo code is reusable, never expires, works in production,
-- skips the $75, issues no new invites, and its runs are marked demo so they stay out of the
-- anonymized analysis, the first 25 and the 45-day re-run. Only complete_run's spend check changes.
alter table invites add column if not exists demo boolean not null default false;
alter table leads add column if not exists demo boolean not null default false;
create or replace function complete_run(p_run uuid, p_code text, p_now timestamptz, p_person jsonb, p_invites jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare n int; is_dev boolean; is_demo boolean;
begin
  if exists (select 1 from invites i join jsonb_array_elements(p_invites) j on i.code = j->>'code') then
    return 'collision';
  end if;
  select dev, demo into is_dev, is_demo from invites where code = p_code;
  insert into people (id, first_name, email, invited_by, invite_code, show_name, created_at)
    values ((p_person->>'id')::uuid, p_person->>'first_name', p_person->>'email',
            nullif(p_person->>'invited_by', '')::uuid, p_code, false, p_now);
  if coalesce(is_dev, false) = false and coalesce(is_demo, false) = false then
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
