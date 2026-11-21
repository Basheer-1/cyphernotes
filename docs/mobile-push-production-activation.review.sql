-- REVIEW ONLY: apply to production Supabase only after FCM E2E device acceptance,
-- approved Vercel production secrets and live HTTPS endpoint are verified.
-- This never runs on isolated Preview because Vercel SSO protects it.
-- Required Supabase Vault secrets:
--   smiunotes_mobile_dispatch_token (same scoped worker secret as Vercel Production)
--   smiunotes_mobile_push_worker_url (EXACT value below)
-- Required Vercel Production secrets:
--   MOBILE_PUSH_DISPATCH_TOKEN, FCM_SERVICE_ACCOUNT_BASE64
--   MOBILE_PUSH_DELIVERY_ENABLED=true (only after release approval)
begin;
create or replace function private.dispatch_mobile_push()
returns void language plpgsql security definer set search_path=''
as $$
declare endpoint text; token text;
begin
 select decrypted_secret into endpoint from vault.decrypted_secrets
 where name='smiunotes_mobile_push_worker_url' limit 1;
 select decrypted_secret into token from vault.decrypted_secrets
 where name='smiunotes_mobile_dispatch_token' limit 1;
 if endpoint is distinct from
   'https://smiunotes.com/api/mobile/v1/internal/push-dispatch'
   or token is null or token !~ '^[0-9a-f]{64}$' then
   return;
 end if;
 perform net.http_post(
   url:=endpoint,
   body:='{}'::jsonb,
   headers:=jsonb_build_object(
     'Content-Type','application/json',
     'Authorization','Bearer '||token
   ),
   timeout_milliseconds:=12000
 );
exception when others then
 raise warning 'Mobile dispatch skipped (%).', sqlstate;
end;
$$;
revoke all on function private.dispatch_mobile_push() from public,anon,authenticated;
commit;
-- Separate activation after recording real device acceptance:
-- select cron.schedule('smiunotes_android_push_dispatch', '*/2 * * * *',
--   'select private.dispatch_mobile_push();');
-- Rollback:
-- select cron.unschedule('smiunotes_android_push_dispatch');
