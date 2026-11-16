-- Async push dispatcher. Never slows down site requests or database writes.
-- Worker endpoint is environment-specific and stored in Vault, not in Git.
begin;
create extension if not exists pg_net with schema extensions;
create or replace function private.dispatch_member_push()
returns void language plpgsql security definer set search_path='' as $pushworker$
declare endpoint text; bearer text;
begin
 select decrypted_secret into endpoint from vault.decrypted_secrets
   where name='smiunotes_push_worker_url' limit 1;
 select decrypted_secret into bearer from vault.decrypted_secrets
   where name='smiunotes_push_dispatch_token' limit 1;
 if endpoint is null or bearer is null or endpoint !~ '^https://[a-z0-9-]+[.]supabase[.]co/functions/v1/web-push-delivery$'
 then return;end if;
 perform net.http_post(
   url:=endpoint,body:='{}'::jsonb,
   headers:=jsonb_build_object(
      'Content-Type','application/json','x-push-dispatch-token',bearer),
   timeout_milliseconds:=12000);
exception when others then
 raise warning 'Web Push dispatch skipped (%).',sqlstate;
end $pushworker$;
revoke all on function private.dispatch_member_push() from public,anon,authenticated;
select cron.schedule('smiunotes-push-delivery','* * * * *',
  'select private.dispatch_member_push();');
commit;