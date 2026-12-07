-- Melissa, Dec 7: first-group codes last until the end of January 9, 2027 (Mountain). A code now expires at the
-- later of 14 days and 2027-01-10 07:00 UTC. The plain 14-day form stays allowed so the old build keeps working
-- until this branch is live. APPLIED to Supabase Dec 7 with the landing page.
alter table public.invites drop constraint if exists invites_check;
alter table public.invites add constraint invites_check check (
  expires_at = issued_at + interval '14 days'
  or expires_at = greatest(issued_at + interval '14 days', timestamptz '2027-01-10 07:00:00+00')
);
