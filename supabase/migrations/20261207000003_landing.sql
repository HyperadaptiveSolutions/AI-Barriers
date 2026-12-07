-- Landing page (Melissa, Dec 7). Request-an-invite answers, and the First 25 tag behind the counter.
alter table public.waitlist
  add column if not exists first_name text check (first_name is null or char_length(first_name) <= 60),
  add column if not exists last_name text check (last_name is null or char_length(last_name) <= 60),
  add column if not exists role text check (role is null or char_length(role) <= 80),
  add column if not exists leads_ai text check (leads_ai is null or char_length(leads_ai) <= 80),
  add column if not exists roi_owner text check (roi_owner is null or char_length(roi_owner) <= 80),
  add column if not exists why text check (why is null or char_length(why) <= 500),
  add column if not exists via text check (via is null or char_length(via) <= 120);
alter table public.invites add column if not exists first25 boolean not null default false;
create index if not exists invites_first25 on public.invites (first25) where first25;
