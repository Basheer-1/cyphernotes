-- Make expiry status visible in the archive within five minutes.
-- The public RLS policy already hides expired posts immediately at midnight.
select cron.schedule(
  'university-updates-archive-past-deadline',
  '*/5 * * * *',
  $$update public.university_updates set status='archived'
      where status='published' and deadline_date < (now() at time zone 'Asia/Karachi')::date$$
);