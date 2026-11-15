-- Two simple public update streams; all published articles remain visible to everyone.
-- Existing university notices stay in Campus Updates by default.
begin;
alter table public.university_updates add column if not exists stream text not null default 'campus'
  check (stream in ('campus','opportunities'));
create index if not exists university_updates_stream_public_idx
  on public.university_updates (stream,status,is_pinned desc,published_at desc);
comment on column public.university_updates.stream is
  'Campus Updates vs Student Opportunities; not a student/department visibility restriction.';
commit;