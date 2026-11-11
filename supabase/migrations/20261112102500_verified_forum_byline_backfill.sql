begin;
-- Fix older provisional bylines after admin identity approval, preserving
-- original author Auth ID and moderator audit history.
update private.forum_threads t set author_name=d.student_name
from private.approved_students d
where d.auth_user_id=t.author_id and d.verification_status='verified'
 and t.author_name='Provisional Student' and t.deleted_at is null;
update private.forum_replies r set author_name=d.student_name
from private.approved_students d
where d.auth_user_id=r.author_id and d.verification_status='verified'
 and r.author_name='Provisional Student' and r.deleted_at is null;
commit;
