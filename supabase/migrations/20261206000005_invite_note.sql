-- Admin panel (Dec 6): a short note on a code Melissa issues ("Board dinner Jan 8"). Stored only, never shown to participants.
alter table public.invites add column if not exists note text check (note is null or char_length(note) between 1 and 80);
