-- Phase 3: limit on guessing invite codes. visitor is a keyed hash of the IP, never the address.
create table if not exists start_failures (
  id bigint generated always as identity primary key,
  visitor text not null check (char_length(visitor) <= 64),
  at timestamptz not null
);
create index if not exists start_failures_visitor_at on start_failures(visitor, at);
alter table start_failures enable row level security;
revoke all on start_failures from anon, authenticated;
