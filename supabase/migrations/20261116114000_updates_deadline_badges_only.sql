-- Deadline is informational: keep published updates and their R2 covers visible.
-- Explicit admin archiving/deletion remains available.
begin;
drop policy if exists university_updates_public_read on public.university_updates;
create policy university_updates_public_read on public.university_updates
  for select to anon,authenticated using (status='published');
-- Disable the previous automatic transition; no published content is removed.
do $$
begin
  if exists (select 1 from cron.job where jobname='university-updates-archive-past-deadline') then
    perform cron.unschedule('university-updates-archive-past-deadline');
  end if;
end $$;
commit;