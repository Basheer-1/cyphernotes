begin;
create table private.mentorship_slots (
  id uuid primary key default gen_random_uuid(),
  mentor_id text not null references private.approved_students(student_id),
  topic text not null check (topic in ('Programming', 'Career guidance')),
  starts_at timestamptz not null,
  withdrawn boolean not null default false,
  venue text not null check (char_length(btrim(venue)) between 1 and 120),
  check (extract(epoch from starts_at) % 1800 = 0)
);
create unique index mentorship_active_mentor_time
  on private.mentorship_slots(mentor_id, starts_at) where not withdrawn;
create table private.mentorship_bookings (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid not null references private.mentorship_slots(id),
  student_id text not null references private.approved_students(student_id),
  student_user_id uuid not null,
  status text not null default 'confirmed' check (status in ('confirmed', 'completed', 'cancelled'))
);
create unique index mentorship_one_booking_per_slot
  on private.mentorship_bookings(slot_id) where status <> 'cancelled';
create index mentorship_bookings_student on private.mentorship_bookings(student_user_id);
alter table private.mentorship_slots enable row level security;
alter table private.mentorship_bookings enable row level security;
revoke all on private.mentorship_slots, private.mentorship_bookings from public, anon, authenticated;

create function public.mentorship_dashboard(p_view text default 'student') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  sid text := private.mentorship_student_id();
  can_mentor boolean := sid is not null and exists (
    select 1 from private.mentorship_mentors where student_id = sid
  );
  can_admin boolean := coalesce(private.is_content_admin(), false);
  slots jsonb;
  sessions jsonb;
  mentors jsonb := '[]'::jsonb;
begin
  if (case p_view when 'student' then sid is null when 'mentor' then not can_mentor
    when 'admin' then not can_admin else true end) then
    raise insufficient_privilege;
  end if;

  select coalesce(jsonb_agg(to_jsonb(q)), '[]'::jsonb) into slots from (
    select s.id, s.topic, s.starts_at, s.venue, a.student_name as mentor
    from private.mentorship_slots s
    join private.mentorship_mentors m on m.student_id = s.mentor_id
    join private.approved_students a on a.student_id = s.mentor_id
    join private.student_identities i on i.student_id = a.student_id and i.user_id = a.auth_user_id
    join auth.users u on u.id = i.user_id and lower(u.email) = lower(a.verified_email)
    where s.starts_at > now() and not s.withdrawn and a.active and a.account_status = 'active'
      and a.verification_status = 'verified' and a.email_verified_at is not null
      and (u.banned_until is null or u.banned_until <= now())
      and (p_view = 'admin' or (p_view = 'mentor' and s.mentor_id = sid)
        or (p_view = 'student' and s.mentor_id <> sid))
      and not exists (select 1 from private.mentorship_bookings b where b.slot_id = s.id and b.status <> 'cancelled')
    order by s.starts_at, s.id limit 60
  ) q;

  select coalesce(jsonb_agg(to_jsonb(q)), '[]'::jsonb) into sessions from (
    select b.id, b.status, s.topic, s.starts_at, s.venue, a.student_name as mentor,
      case when p_view <> 'student' then student.student_name end as student
    from private.mentorship_bookings b
    join private.mentorship_slots s on s.id = b.slot_id
    join private.approved_students a on a.student_id = s.mentor_id
    join private.approved_students student on student.student_id = b.student_id
    where (p_view = 'student' and b.student_user_id = auth.uid() and b.student_id = sid)
      or (p_view = 'mentor' and s.mentor_id = sid) or p_view = 'admin'
    order by (b.status = 'confirmed') desc, s.starts_at desc, b.id limit 60
  ) q;

  if p_view = 'admin' then
    select coalesce(jsonb_agg(jsonb_build_object('id', m.student_id, 'name', a.student_name)
      order by a.student_name, m.student_id), '[]'::jsonb) into mentors
    from private.mentorship_mentors m join private.approved_students a using (student_id);
  end if;
  return jsonb_build_object('slots', slots, 'sessions', sessions, 'mentors', mentors);
end;
$$;

create function public.mentorship_change(
  p_action text, p_id uuid default null, p_topic text default null,
  p_start timestamptz default null, p_venue text default null, p_mentor text default null
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  sid text := private.mentorship_student_id();
  can_admin boolean := coalesce(private.is_content_admin(), false);
  can_mentor boolean := sid is not null and exists (
    select 1 from private.mentorship_mentors where student_id = sid
  );
  mentor text;
  mentor_user uuid;
  target private.mentorship_slots%rowtype;
  booking private.mentorship_bookings%rowtype;
begin
  if p_action in ('book', 'cancel') and sid is null then raise insufficient_privilege; end if;
  if p_action in ('add_slot', 'complete', 'remove_slot', 'admin_cancel')
    and not (can_admin or can_mentor) then raise insufficient_privilege; end if;

  if p_action = 'add_slot' then
    mentor := case when p_mentor is null then sid when can_admin then p_mentor end;
    if mentor is null or not exists (
      select 1 from private.mentorship_mentors where student_id = mentor for share
    ) then return false; end if;
    if p_start is null or p_start <= now() or p_start > now() + interval '180 days'
      or (extract(epoch from p_start) % 1800) <> 0
      or p_topic is null or p_topic not in ('Programming', 'Career guidance')
      or p_venue is null or char_length(btrim(p_venue)) not between 1 and 120
    then return false; end if;
    insert into private.mentorship_slots (mentor_id, topic, starts_at, venue)
      values (mentor, p_topic, p_start, btrim(p_venue)) on conflict do nothing;
    return found;
  end if;

  if p_action in ('book', 'remove_slot') then
    select * into target from private.mentorship_slots where id = p_id for update;
    if not found or target.withdrawn or target.starts_at <= now() then return false; end if;
    if p_action = 'remove_slot' then
      if not can_admin and target.mentor_id <> sid then raise insufficient_privilege; end if;
      update private.mentorship_slots s set withdrawn = true where s.id = p_id and not exists (
        select 1 from private.mentorship_bookings b where b.slot_id = s.id and b.status <> 'cancelled'
      );
      return found;
    end if;

    select u.id into mentor_user from private.mentorship_mentors m
      join private.approved_students a on a.student_id = m.student_id
      join private.student_identities i on i.student_id = a.student_id and i.user_id = a.auth_user_id
      join auth.users u on u.id = i.user_id and lower(u.email) = lower(a.verified_email)
      where m.student_id = target.mentor_id and a.active and a.account_status = 'active'
        and a.verification_status = 'verified' and a.email_verified_at is not null
        and (u.banned_until is null or u.banned_until <= now()) for share of m;
    if target.mentor_id = sid or mentor_user is null then return false; end if;
    -- Serialize this student's bookings so concurrent requests cannot overlap.
    perform pg_advisory_xact_lock(hashtextextended(sid, 0));
    if exists (
      select 1 from private.mentorship_bookings b join private.mentorship_slots s on s.id = b.slot_id
      where b.student_id = sid and b.status = 'confirmed' and s.starts_at = target.starts_at
    ) then return false; end if;
    insert into private.mentorship_bookings (slot_id, student_id, student_user_id)
      values (target.id, sid, auth.uid()) on conflict do nothing;
    if not found then return false; end if;
    perform private.send_member_notification(mentor_user, 'account',
      'Mentorship session booked', 'A student booked one of your mentorship slots.',
      '/mentorship?view=mentor');
    return true;
  end if;

  if p_action not in ('cancel', 'admin_cancel', 'complete') or p_action is null then return false; end if;
  select * into booking from private.mentorship_bookings where id = p_id for update;
  if not found or booking.status <> 'confirmed' then return false; end if;
  select * into target from private.mentorship_slots where id = booking.slot_id;
  if p_action = 'cancel' then
    if booking.student_user_id <> auth.uid() or booking.student_id <> sid then raise insufficient_privilege; end if;
    if target.starts_at <= now() then return false; end if;
  elsif not can_admin and not (can_mentor and target.mentor_id = sid) then
    raise insufficient_privilege;
  end if;
  if p_action = 'complete' and target.starts_at + interval '30 minutes' > now() then return false; end if;
  update private.mentorship_bookings
    set status = case when p_action = 'complete' then 'completed' else 'cancelled' end
    where id = p_id;
  if p_action <> 'cancel' then
    perform private.send_member_notification(booking.student_user_id, 'account',
      case when p_action = 'complete' then 'Mentorship session completed' else 'Mentorship session cancelled' end,
      'Open Mentorship to view your session status.', '/mentorship');
  else
    select auth_user_id into mentor_user from private.approved_students where student_id = target.mentor_id;
    perform private.send_member_notification(mentor_user, 'account',
      'Mentorship session cancelled', 'A student cancelled their mentorship booking.',
      '/mentorship?view=mentor');
  end if;
  return true;
end;
$$;
revoke all on function public.mentorship_dashboard(text) from public, anon;
revoke all on function public.mentorship_change(text,uuid,text,timestamptz,text,text) from public, anon;
grant execute on function public.mentorship_dashboard(text) to authenticated;
grant execute on function public.mentorship_change(text,uuid,text,timestamptz,text,text) to authenticated;
commit;
