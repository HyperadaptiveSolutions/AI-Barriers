-- Phase 5: recordings of the fixed lines. Private; only the server's secret key reads or writes it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('voice', 'voice', false, 5242880, array['audio/mpeg'])
on conflict (id) do nothing;
