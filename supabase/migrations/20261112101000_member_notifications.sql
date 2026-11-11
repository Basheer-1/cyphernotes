-- User-scoped notification inbox. Guests cannot access notifications.
begin;
create table private.member_notifications(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id),
 category text not null check(category in ('verification','contributor','admin','account')),
 title text not null check(length(title) between 1 and 120),
 message text not null check(length(message) between 1 and 500),
 href text not null check(length(href) between 1 and 200 and left(href,1)='/'),
 created_at timestamptz not null default now(),
 read_at timestamptz
);
create index member_notifications_user_time on private.member_notifications(user_id,created_at desc);
alter table private.member_notifications enable row level security;
revoke all on private.member_notifications from public,anon,authenticated;
grant all on private.member_notifications to service_role;

create function private.send_member_notification(
 p_user uuid,p_category text,p_title text,p_message text,p_href text)
returns void language plpgsql security definer set search_path='' as $fn$
begin
 if p_user is null then return;end if;
 insert into private.member_notifications(user_id,category,title,message,href)
 values(p_user,p_category,p_title,p_message,p_href);
end $fn$;
revoke all on function private.send_member_notification(uuid,text,text,text,text)
 from public,anon,authenticated;

create function private.student_identity_notifications()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if new.verification_status is distinct from old.verification_status and new.auth_user_id is not null then
  if new.verification_status='verified' then
   perform private.send_member_notification(new.auth_user_id,'verification',
    'Student ID verified','Your Student Card has been approved. Your account is now verified.',
    '/profile/verification');
  elsif new.verification_status='pending' and old.verification_status='submitted' then
   perform private.send_member_notification(new.auth_user_id,'verification',
    'New Student Card required',
    'Your previous submission was not accepted. Please upload a correct Student Card within 72 hours.',
    '/profile/verification');
  end if;
 end if;
 return new;
end $fn$;
create trigger notify_student_identity_transition
 after update of verification_status on private.approved_students
 for each row execute function private.student_identity_notifications();

create function private.card_submission_admin_notification()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare a record;
begin
 for a in select user_id from public.staff_members where role='admin' loop
  perform private.send_member_notification(a.user_id,'admin','Student Card awaiting review',
  'A student submitted identity evidence for administrator review.',
  '/admin/students/verification');
 end loop;
 return new;
end $fn$;
create trigger notify_admin_new_card after insert on private.student_card_submissions
 for each row execute function private.card_submission_admin_notification();

create function private.contributor_application_notifications()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare a record;
begin
 if TG_OP='INSERT' then
  perform private.send_member_notification(new.user_id,'contributor',
   'Contributor application submitted','Your application was received and is awaiting review.',
   '/profile/contribute');
  for a in select user_id from public.staff_members where role='admin' loop
   perform private.send_member_notification(a.user_id,'admin',
   'New contributor application','A contributor application is awaiting a decision.',
   '/admin/contributors');
  end loop;
 elsif new.status is distinct from old.status then
  perform private.send_member_notification(new.user_id,'contributor',
   'Contributor application '||replace(new.status,'_',' '),
   'Your contributor application status has changed. Open the application page for details.',
   '/profile/contribute');
 end if;
 return new;
end $fn$;
create trigger notify_contributor_application
 after insert or update of status on private.contributor_applications
 for each row execute function private.contributor_application_notifications();

create function private.my_member_notifications() returns jsonb
language plpgsql stable security definer set search_path='' as $fn$
begin
 if auth.uid() is null or not (private.is_student() or private.is_staff())
 then raise insufficient_privilege;end if;
 return jsonb_build_object(
  'unread',(select count(*) from private.member_notifications
    where user_id=auth.uid() and read_at is null),
  'items',coalesce((select jsonb_agg(x) from (
    select id,category,title,message,href,created_at,read_at
    from private.member_notifications where user_id=auth.uid()
    order by created_at desc,id desc limit 40
  ) x),'[]'::jsonb)
 );
end $fn$;
revoke all on function private.my_member_notifications() from public,anon;
grant execute on function private.my_member_notifications() to authenticated;
create function public.my_member_notifications() returns jsonb
language sql security invoker set search_path='' as $fn$
 select private.my_member_notifications()
$fn$;
revoke all on function public.my_member_notifications() from public,anon;
grant execute on function public.my_member_notifications() to authenticated;

create function private.mark_member_notification_read(p_id uuid) returns void
language plpgsql security definer set search_path='' as $fn$
begin
 if auth.uid() is null or not (private.is_student() or private.is_staff()) then raise insufficient_privilege;end if;
 update private.member_notifications set read_at=coalesce(read_at,now())
 where id=p_id and user_id=auth.uid();
end $fn$;
revoke all on function private.mark_member_notification_read(uuid) from public,anon;
grant execute on function private.mark_member_notification_read(uuid) to authenticated;
create function public.mark_member_notification_read(p_id uuid) returns void
language sql security invoker set search_path='' as $fn$
 select private.mark_member_notification_read(p_id)
$fn$;
revoke all on function public.mark_member_notification_read(uuid) from public,anon;
grant execute on function public.mark_member_notification_read(uuid) to authenticated;
commit;