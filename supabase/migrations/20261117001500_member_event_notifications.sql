-- Durable, private, opt-out-able in-app notification delivery.
-- Existing verification and contributor notifications remain untouched.
begin;
alter table private.member_notifications
  add column if not exists event_key text;
create unique index if not exists member_notifications_one_event
  on private.member_notifications(user_id,event_key)
  where event_key is not null;
alter table private.member_notifications
  drop constraint if exists member_notifications_category_check;
alter table private.member_notifications
  add constraint member_notifications_category_check
  check(category in ('verification','contributor','admin','account','updates','notes','community','support'));

create table if not exists private.member_notification_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 notify_updates boolean not null default true,
 notify_notes boolean not null default true,
 updated_at timestamptz not null default now()
);
alter table private.member_notification_preferences enable row level security;
revoke all on private.member_notification_preferences from public,anon,authenticated;

create or replace function public.my_notification_preferences()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p record;
begin
 if auth.uid() is null or not (private.is_student() or private.is_staff())
 then raise insufficient_privilege; end if;
 select notify_updates,notify_notes into p
 from private.member_notification_preferences where user_id=auth.uid();
 return jsonb_build_object('notify_updates',coalesce(p.notify_updates,true),
   'notify_notes',coalesce(p.notify_notes,true));
end $$;
revoke all on function public.my_notification_preferences() from public,anon;
grant execute on function public.my_notification_preferences() to authenticated;

create or replace function public.set_my_notification_preferences(
 p_updates boolean,p_notes boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not (private.is_student() or private.is_staff())
 then raise insufficient_privilege; end if;
 if p_updates is null or p_notes is null then
  raise exception 'Choose both notification preferences';
 end if;
 insert into private.member_notification_preferences(user_id,notify_updates,notify_notes)
 values(auth.uid(),p_updates,p_notes)
 on conflict(user_id) do update
 set notify_updates=excluded.notify_updates,
     notify_notes=excluded.notify_notes,updated_at=now();
end $$;
revoke all on function public.set_my_notification_preferences(boolean,boolean) from public,anon;
grant execute on function public.set_my_notification_preferences(boolean,boolean) to authenticated;

-- Server-trigger-only idempotent dispatcher; no client insert privilege.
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
end $$;
revoke all on function private.notify_member_event(uuid,text,text,text,text,text)
from public,anon,authenticated;

-- One update published -> one notification per registered active member.
-- Re-saving a published update must never broadcast it again.
create or replace function private.notify_university_update_publish()
returns trigger language plpgsql security definer set search_path='' as $$
declare member record;
begin
 if new.status='published' and
    (tg_op='INSERT' or old.status is distinct from 'published') then
   for member in
    select distinct a.auth_user_id as id
    from private.approved_students a
    where a.auth_user_id is not null and a.active and a.account_status='active'
      and a.email_verified_at is not null
   loop
    perform private.notify_member_event(member.id,'updates','New university update',
      left(new.title,180),'/updates/'||new.slug,
      'update-published:'||new.id::text);
   end loop;
 end if;
 return new;
end $$;
drop trigger if exists member_notify_update_publish on public.university_updates;
create trigger member_notify_update_publish
after insert or update of status on public.university_updates
for each row execute function private.notify_university_update_publish();

create or replace function private.notify_university_update_draft()
returns trigger language plpgsql security definer set search_path='' as $$
declare a record;
begin
 if new.status='draft' then
  for a in select user_id from public.staff_members where role='admin' loop
   if a.user_id <> new.author_id then
    perform private.notify_member_event(a.user_id,'admin','University update awaiting review',
      'An Updates Editor created a draft. Review its accuracy before publishing.',
      '/updates/manage','update-review:'||new.id::text);
   end if;
  end loop;
 end if;
 return new;
end $$;
drop trigger if exists member_notify_update_draft on public.university_updates;
create trigger member_notify_update_draft
after insert on public.university_updates
for each row execute function private.notify_university_update_draft();

-- Note publication: contributor gets status and opted-in members get
-- general catalogue alert. Restricted PDFs are still access-controlled.
create or replace function private.notify_note_published()
returns trigger language plpgsql security definer set search_path='' as $$
declare member record;
begin
 if new.status='published' and
    (tg_op='INSERT' or old.status is distinct from 'published') then
    perform private.notify_member_event(new.contributor_id,'contributor',
      'Your note was published',
      'Your contribution is now available on the notes catalogue.',
      '/notes/'||new.id::text,'note-owner-published:'||new.id::text);
    for member in
      select distinct a.auth_user_id id from private.approved_students a
      where a.auth_user_id is not null and a.active
        and a.account_status='active' and a.email_verified_at is not null
        and (not new.is_sensitive or
          (a.verification_status='verified' and a.student_card_verified_at is not null))
    loop
     if member.id <> new.contributor_id then
      perform private.notify_member_event(member.id,'notes','New notes published',
        left(new.title,180),'/notes/'||new.id::text,
        'note-published:'||new.id::text);
     end if;
    end loop;
 end if;
 return new;
end $$;
drop trigger if exists member_notify_note_published on public.notes;
create trigger member_notify_note_published
after insert or update of status on public.notes
for each row execute function private.notify_note_published();

-- Alert admins only once the conversion actually completed, not on
-- every draft keystroke, PDF upload or page conversion progress event.
create or replace function private.notify_render_ready()
returns trigger language plpgsql security definer set search_path='' as $$
declare a record;
begin
 if new.state='ready' and (tg_op='INSERT' or old.state is distinct from 'ready')
   and exists(select 1 from public.notes n where n.id=new.note_id and n.status='draft')
 then
  for a in select user_id from public.staff_members where role='admin' loop
   if a.user_id<>new.created_by then
    perform private.notify_member_event(a.user_id,'admin','Note ready for approval',
      'A contributor finished converting the PDF pages. Review the draft.',
      '/staff/notes/'||new.note_id::text,
      'note-ready:'||new.id::text);
   end if;
  end loop;
 end if;
 return new;
end $$;
drop trigger if exists member_notify_render_ready on public.note_renders;
create trigger member_notify_render_ready
after insert or update of state on public.note_renders
for each row execute function private.notify_render_ready();

create or replace function private.notify_contact_received()
returns trigger language plpgsql security definer set search_path='' as $$
declare a record;
begin
 for a in select user_id from public.staff_members where role='admin' loop
  perform private.notify_member_event(a.user_id,'admin','New contact message',
   'A message was received through the contact page.',
   '/admin/messages','contact:'||new.id::text);
 end loop;
 return new;
end $$;
drop trigger if exists member_notify_contact_received on public.contact_messages;
create trigger member_notify_contact_received after insert on public.contact_messages
for each row execute function private.notify_contact_received();

create or replace function private.notify_recovery_received()
returns trigger language plpgsql security definer set search_path='' as $$
declare a record;
begin
 for a in select user_id from public.staff_members where role='admin' loop
  perform private.notify_member_event(a.user_id,'admin','Account recovery request',
   'A student requested account recovery. Review it privately.',
   '/admin/students','recovery:'||new.id::text);
 end loop;
 return new;
end $$;
drop trigger if exists member_notify_recovery_received on private.student_recovery_requests;
create trigger member_notify_recovery_received after insert on private.student_recovery_requests
for each row execute function private.notify_recovery_received();

create or replace function private.notify_support_claim()
returns trigger language plpgsql security definer set search_path='' as $$
declare a record;
begin
 if new.status='pending' and new.proof_ready
    and (tg_op='INSERT' or old.proof_ready is distinct from true
         or old.status is distinct from 'pending') then
   for a in select user_id from public.staff_members where role='admin' loop
    perform private.notify_member_event(a.user_id,'admin','New support receipt',
      'A new payment receipt is ready for review.',
      '/admin/support','support-review:'||new.id::text);
   end loop;
 end if;
 if tg_op='UPDATE' and new.status is distinct from old.status
   and new.status in ('verified','rejected') and new.user_id is not null then
    perform private.notify_member_event(new.user_id,'support','Support receipt reviewed',
      case when new.status='verified' then 'Your support receipt was verified.'
           else 'Your support receipt needs attention. Open the support page.' end,
      '/support','support-decision:'||new.id::text||':'||new.status);
 end if;
 return new;
end $$;
drop trigger if exists member_notify_support_claim on private.support_claims;
create trigger member_notify_support_claim after insert or update of status,proof_ready on private.support_claims
for each row execute function private.notify_support_claim();

create or replace function private.notify_updates_editor_role()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  perform private.notify_member_event(new.user_id,'account','Updates Editor access granted',
   'You can now prepare university updates for administrator review.',
   '/updates/manage','updates-editor-grant:'||new.assigned_at::text);
  return new;
 end if;
 perform private.notify_member_event(old.user_id,'account','Updates Editor access removed',
   'Your Updates Editor permissions were removed. Your other account roles are unchanged.',
   '/profile','updates-editor-revoke:'||txid_current()::text);
 return old;
end $$;
drop trigger if exists member_notify_updates_editor_role on public.updates_editors;
create trigger member_notify_updates_editor_role
after insert or delete on public.updates_editors
for each row execute function private.notify_updates_editor_role();

commit;