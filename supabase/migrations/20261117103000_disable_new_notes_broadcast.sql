-- New notes broadcasts are noisy: permanently stop sending them to all members.
-- Keep the private author-only publication confirmation and admin approval alerts.
begin;
create or replace function private.notify_note_published()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status='published' and
     (tg_op='INSERT' or old.status is distinct from 'published') then
    perform private.notify_member_event(new.contributor_id,'contributor',
      'Your note was published',
      'Your contribution is now available on the notes catalogue.',
      '/notes/'||new.id::text,'note-owner-published:'||new.id::text);
  end if;
  return new;
end $$;
-- Remove any prior broadcast alerts only, never someone's author approval.
delete from private.member_notifications
where category='notes' and event_key like 'note-published:%';
commit;