-- A registration deadline can legitimately occur BEFORE an event date.
-- Keep both dates independently accurate rather than enforcing their order.
begin;
alter table public.university_updates drop constraint if exists deadline_chronology;
commit;
