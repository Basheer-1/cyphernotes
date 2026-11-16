-- Additional low-noise community/account alerts, plus fail-safe delivery.
-- Notification subsystem must NEVER block publishing, approving, or uploads.
begin;
create or replace function private.notify_member_event(
 p_user uuid,p_category text,p_title text,p_message text,p_href text,p_key text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_user is null or p_key is null then return;end if;
 if p_category='updates' and exists(
   select 1 from private.member_notification_preferences
   where user_id=p_user and not notify_updates) then return;end if;
 if p_category='notes' and exists(
   select 1 from private.member_notification_preferences
   where user_id=p_user and not notify_notes) then return;end if;
 insert into private.member_notifications(user_id,category,title,message,href,event_key)
 values(p_user,p_category,left(p_title,120),left(p_message,500),left(p_href,200),left(p_key,180))
 on conflict(user_id,event_key) where event_key is not null do nothing;
exception when others then
 -- Alert failures must not prevent note publishing, Student Card review or
 -- university updates from being saved.
 raise warning 'Member notification delivery skipped (%).',sqlstate;
end $$;
revoke all on function private.notify_member_event(uuid,text,text,text,text,text)
 from public,anon,authenticated;

create or replace function private.notify_community_reply()
returns trigger language plpgsql security definer set search_path='' as $$
declare recipient uuid;
begin
 if new.deleted_at is not null then return new;end if;
 select author_id into recipient from private.forum_threads
 where id=new.thread_id and deleted_at is null;
 if recipient is not null and recipient<>new.author_id then
  perform private.notify_member_event(recipient,'community','New reply to your discussion',
   'Someone replied to your SMIUNotes community discussion.',
   '/community','reply:'||new.id::text);
 end if;
 return new;
end $$;
drop trigger if exists member_notify_community_reply on private.forum_replies;
create trigger member_notify_community_reply
 after insert on private.forum_replies
 for each row execute function private.notify_community_reply();

create or replace function private.notify_community_restriction()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.active and (tg_op='INSERT' or old.active is distinct from true
     or old.until_at is distinct from new.until_at) then
   perform private.notify_member_event(new.user_id,'account',
    'Community access restricted',
    'Your community posting permissions have been restricted by moderation. Check community rules.',
    '/community','community-restriction:'||txid_current()::text||':'||new.user_id::text);
 elsif tg_op='UPDATE' and old.active and not new.active then
   perform private.notify_member_event(new.user_id,'account',
    'Community restriction lifted',
    'Your community posting permissions have been restored.',
    '/community','community-restored:'||txid_current()::text||':'||new.user_id::text);
 end if;
 return new;
end $$;
drop trigger if exists member_notify_community_restriction on private.forum_restrictions;
create trigger member_notify_community_restriction
 after insert or update of active,until_at on private.forum_restrictions
 for each row execute function private.notify_community_restriction();

create or replace function private.notify_account_status_change()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.auth_user_id is null or new.account_status is not distinct from old.account_status
 then return new;end if;
 if new.account_status='active' and old.account_status<>'active' then
  perform private.notify_member_event(new.auth_user_id,'account','Student account reactivated',
    'Your SMIUNotes account is active again. Sign in to continue.',
    '/profile','account-reactivated:'||new.student_id::text||':'||new.claim_generation::text);
 end if;
 return new;
end $$;
drop trigger if exists member_notify_account_status_change on private.approved_students;
create trigger member_notify_account_status_change
 after update of account_status on private.approved_students
 for each row execute function private.notify_account_status_change();
commit;