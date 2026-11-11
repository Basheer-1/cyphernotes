-- Apply in Supabase projects with pg_cron enabled. This is intentionally
-- excluded from local PGlite migration tests.
select cron.schedule('cyphernotes-expire-provisional','*/15 * * * *',
  'select private.expire_provisional_students()');
