begin;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('notes', 'notes', false, 20971520, array['application/pdf']);
-- Exact canonical paths avoid unsafe UUID casts on untrusted object names.
create policy cypher_pdf_read on storage.objects for select to authenticated
using (bucket_id = 'notes' and exists (
  select 1 from public.note_files f where f.object_path = name and private.can_read_note_file(f.note_id)
));
create policy cypher_pdf_insert on storage.objects for insert to authenticated
with check (bucket_id = 'notes' and exists (
  select 1 from public.note_files f where f.object_path = name and private.can_manage_note(f.note_id)
));
create policy cypher_pdf_delete on storage.objects for delete to authenticated
using (bucket_id = 'notes' and exists (
  select 1 from public.note_files f where f.object_path = name and private.can_manage_note(f.note_id)
));
-- Deliberately no anonymous SELECT and no UPDATE/upsert policy.
commit;
