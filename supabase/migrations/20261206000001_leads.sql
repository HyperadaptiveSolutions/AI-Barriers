-- Phase 4: the lead store. One row per completed run. Service role only.
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null unique references public.runs(id),
  person_id uuid references public.people(id),
  first_name text not null,
  last_name text not null default '',
  org text not null default '',
  email text not null,
  barriers text[] not null default '{}',
  start_with text not null default '',
  first_move text not null default '',
  map_text text not null,
  email_id text,
  email_error text,
  created_at timestamptz not null default now()
);
create index leads_email_idx on public.leads (lower(email), created_at desc);
alter table public.leads enable row level security;
revoke all on public.leads from anon, authenticated;
