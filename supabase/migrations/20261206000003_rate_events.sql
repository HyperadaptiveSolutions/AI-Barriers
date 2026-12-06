-- Spend limits (Dec 6): sliding-window counters for the sorter, the map email and the waitlist.
-- key is "run:<uuid>", "visitor:<keyed hash of the IP>" or "all". Never a raw IP.
create table if not exists rate_events (
  id bigint generated always as identity primary key,
  bucket text not null check (char_length(bucket) <= 16),
  key text not null check (char_length(key) <= 64),
  at timestamptz not null
);
create index if not exists rate_events_bucket_key_at on rate_events(bucket, key, at);
alter table rate_events enable row level security;
revoke all on rate_events from anon, authenticated;
