-- Preserve rejected evidence without blocking a new card upload.
begin;
create or replace function private.can_upload_student_card(p_path text)
returns boolean language sql stable security definer set search_path='' as $fn$
 select auth.uid() is not null and private.is_student()
 and p_path ~ ('^'||auth.uid()::text||'/[0-9a-f-]{36}\.(jpg|png|webp)$')
 and exists(
   select 1 from private.approved_students d
   where d.auth_user_id=auth.uid()
   and d.verification_status='pending'
   and d.provisional_until>now()
   and not exists(select 1 from private.student_card_submissions c
      where c.student_id=d.student_id)
 )
 and (
  select count(*) from storage.objects o
  where o.bucket_id='student-cards'
  and o.name like auth.uid()::text||'/%'
  and not exists(select 1 from private.student_card_submissions c
    where c.object_path=o.name)
  and not exists(select 1 from private.student_card_review_history h
    where h.object_path=o.name)
 ) < 3;
$fn$;
commit;