-- Read-only aggregate baseline. No names, emails, Student IDs, tokens or hashes of individual users are printed.
begin transaction isolation level repeatable read read only;
select jsonb_build_object(
 'auth_users',(select count(*) from auth.users),
 'approved_students',(select count(*) from private.approved_students),
 'student_identities',(select count(*) from private.student_identities),
 'staff_members',(select count(*) from public.staff_members),
 'notes',(select count(*) from public.notes),
 'note_files',(select count(*) from public.note_files),
 'note_pages',(select count(*) from public.note_pages),
 'contact_messages',(select count(*) from public.contact_messages),
 'storage_objects',(select count(*) from storage.objects),
 'note_owners_hash',(select md5(coalesce(string_agg(id::text||':'||contributor_id::text,',' order by id),'')) from public.notes),
 'student_bindings_hash',(select md5(coalesce(string_agg(student_id||':'||coalesce(auth_user_id::text,'')||':'||coalesce(verified_email,'')||':'||account_status,',' order by student_id),'')) from private.approved_students),
 'staff_roles_hash',(select md5(coalesce(string_agg(user_id::text||':'||role,',' order by user_id),'')) from public.staff_members),
 'private_buckets',(select coalesce(jsonb_object_agg(id,not public),'{}') from storage.buckets)
) as backup_inventory;
commit;
