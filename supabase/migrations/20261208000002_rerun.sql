-- 45-day re-run (Melissa, Dec 8). NOT APPLIED: Melissa approves before it runs. Apply after 20261208000001_payments.sql.
-- invites.rerun_of: the lead a re-run code re-runs (its map shows next to the new one).
-- leads.rerun_of: a re-run's lead points at the first run, so it never gets a re-run of its own.
-- leads.rerun_sent_at / rerun_code: the daily job sends each first run one re-run email, once.
alter table public.invites add column if not exists rerun_of uuid references public.leads(id);
alter table public.leads
  add column if not exists rerun_of uuid references public.leads(id),
  add column if not exists rerun_sent_at timestamptz,
  add column if not exists rerun_code text;
create index if not exists leads_rerun_due on public.leads (created_at) where rerun_sent_at is null and rerun_of is null;
