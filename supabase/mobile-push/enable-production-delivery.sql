begin;

-- Retain the in-app inbox and skip stale push messages from before rollout.
update private.mobile_push_deliveries d
set abandoned_at = now()
from private.member_notifications n
where n.id = d.notification_id
  and d.delivered_at is null
  and d.abandoned_at is null
  and n.created_at < now() - interval '1 day';

-- Web Push has its own job. Android uses the existing Vault-backed FCM worker.
select cron.schedule(
  'smiunotes-android-push-delivery',
  '* * * * *',
  'select private.dispatch_mobile_push()'
);

commit;
