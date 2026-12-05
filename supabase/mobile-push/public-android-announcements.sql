begin;
create table private.mobile_public_announcements (
  id uuid primary key references public.university_updates(id) on delete cascade,
  attempts int not null default 0,
  due_at timestamptz not null default now(),
  claimed_until timestamptz,
  sent_at timestamptz
);
alter table private.mobile_public_announcements enable row level security;
revoke all on private.mobile_public_announcements from public, anon, authenticated;

create function private.queue_mobile_public_announcement() returns trigger
language plpgsql security definer set search_path='' as $fn$
begin
  if new.status='published' and (tg_op='INSERT' or old.status is distinct from 'published') then
    insert into private.mobile_public_announcements(id) values(new.id) on conflict do nothing;
  end if;
  return new;
end
$fn$;
revoke all on function private.queue_mobile_public_announcement() from public, anon, authenticated;
create trigger queue_mobile_public_announcement after insert or update of status on public.university_updates
for each row execute function private.queue_mobile_public_announcement();

create function public.mobile_public_announcement_claim(p_secret text) returns jsonb
language plpgsql security definer set search_path='' as $fn$
declare item jsonb;
begin
  if not private.mobile_push_worker_authorized(p_secret) then raise insufficient_privilege; end if;
  with candidate as (
    select q.id from private.mobile_public_announcements q
    join public.university_updates u on u.id=q.id and u.status='published'
    where q.sent_at is null and q.attempts < 5 and q.due_at <= now()
      and (q.claimed_until is null or q.claimed_until < now())
    order by q.due_at, q.id limit 1 for update of q skip locked
  ), claimed as (
    update private.mobile_public_announcements q
    set attempts=q.attempts+1, claimed_until=now()+interval '90 seconds'
    from candidate c where q.id=c.id returning q.id, q.attempts
  )
  select jsonb_build_object('id',c.id,'attempt',c.attempts,
    'title',left(regexp_replace(u.title,'[[:cntrl:]]',' ','g'),180))
  into item from claimed c join public.university_updates u on u.id=c.id;
  return item;
end
$fn$;
create function public.mobile_public_announcement_complete(p_secret text,p_id uuid,p_attempt int,p_sent boolean) returns boolean
language plpgsql security definer set search_path='' as $fn$
begin
  if not private.mobile_push_worker_authorized(p_secret) then raise insufficient_privilege; end if;
  update private.mobile_public_announcements
  set sent_at=case when p_sent then now() end,
      claimed_until=null,
      due_at=now()+interval '2 minutes' * p_attempt
  where id=p_id and attempts=p_attempt and sent_at is null and claimed_until is not null;
  return found;
end
$fn$;
revoke all on function public.mobile_public_announcement_claim(text) from public;
revoke all on function public.mobile_public_announcement_complete(text,uuid,int,boolean) from public;
grant execute on function public.mobile_public_announcement_claim(text) to anon;
grant execute on function public.mobile_public_announcement_complete(text,uuid,int,boolean) to anon;
commit;
