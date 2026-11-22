-- SMIUNotes public-release security gate (READ-ONLY)
-- Execute in Supabase SQL Editor for the intended project.
-- Returns metadata only, never reads student records/credentials.
-- Review flagged results before publishing the source repository.
with public_tables as (
 select count(*)::integer as total,
        count(*) filter (where not c.relrowsecurity)::integer as without_rls
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and c.relkind in ('r','p')
), buckets as (
 select count(*)::integer as total,
        count(*) filter (where public)::integer as publicly_readable
 from storage.buckets
), anon_definers as (
 select count(*)::integer as total,
        count(*) filter (where p.proname not in (
          'mobile_push_worker_claim',
          'mobile_push_worker_complete',
          'resolve_council_admin_login'
        ))::integer as unexpected
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.prosecdef
   and has_function_privilege('anon',p.oid,'EXECUTE')
)
select public_tables.total as public_tables,
 public_tables.without_rls as tables_missing_rls,
 buckets.total as storage_buckets,
 buckets.publicly_readable as public_storage_buckets,
 anon_definers.total as anon_executable_security_definers,
 anon_definers.unexpected as unexpected_anon_definers
from public_tables cross join buckets cross join anon_definers;

-- Inspect current exposed security-definer functions and their grants.
-- Even allowed/existing functions still require review of their auth logic.
select p.proname as function_name,
 pg_get_function_identity_arguments(p.oid) as arguments,
 has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.prosecdef
  and (has_function_privilege('anon',p.oid,'EXECUTE')
    or has_function_privilege('authenticated',p.oid,'EXECUTE'))
order by p.proname;

-- Look for public tables with broad grants; RLS is a separate row-level gate.
select table_name, privilege_type, grantee
from information_schema.role_table_grants
where table_schema='public' and grantee in ('anon','authenticated')
order by table_name,grantee,privilege_type;
