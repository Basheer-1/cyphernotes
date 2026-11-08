-- Disposable migrated database only. All messages and counters roll back.
begin;
insert into auth.users(id) values('81000000-0000-4000-8000-000000000001'),('81000000-0000-4000-8000-000000000002');
insert into public.staff_members(user_id,role) values('81000000-0000-4000-8000-000000000001','admin'),('81000000-0000-4000-8000-000000000002','contributor');
set local role service_role;
do $$ declare result text; begin
 result:=public.send_contact_message('Visitor','visitor@example.test','question','A valid contact message.','',4000);
 assert result='sent','Anonymous contact submission failed';
 assert public.send_contact_message('Visitor','visitor@example.test','question','Second valid message.','',4000)='sent';
 assert public.send_contact_message('Visitor','visitor@example.test','question','Third valid message.','',4000)='sent';
 assert public.send_contact_message('Visitor','VISITOR@example.test','question','Fourth valid message.','',4000)='rate_limited','Email limit bypassed by case';
 assert public.send_contact_message('Bot','bot@example.test','question','Ignore the honeypot.','https://spam.test',4000)='sent','Honeypot response differs';
 assert public.send_contact_message('Quick','quick@example.test','question','Too quick to accept.','',1)='invalid','Timing gate ignored';
 assert public.send_contact_message('Invalid','invalid','question','Invalid email address.','',4000)='invalid','Invalid email accepted';
 assert public.send_contact_message('Invalid','invalid@example.test','forged','Invalid topic value.','',4000)='invalid','Unknown topic accepted';
 assert public.send_contact_message('Invalid','invalid@example.test','privacy',repeat('x',4001),'',4000)='invalid','Oversized body accepted';
 assert public.send_contact_message(null,'invalid@example.test','privacy','Null name in request.','',4000)='invalid','Null accepted';
 assert public.send_contact_message('Invalid','bad'||chr(7)||'@example.test','privacy','Control email rejected.','',4000)='invalid','Email control accepted';

end $$;
reset role;
set local role anon;
do $$ begin
 begin perform public.send_contact_message('Bypass','bypass@example.test','question','Captcha bypass attempt.','',4000);raise exception 'Captcha bypass RPC exposed';exception when insufficient_privilege then null;end;
 begin perform 1 from public.contact_messages;raise exception 'Anonymous inbox read';exception when insufficient_privilege then null;end;
 begin insert into public.contact_messages(name,email,topic,message) values('Bypass','bypass@example.test','other','Bypass the validator.');raise exception 'Anonymous direct insert';exception when insufficient_privilege then null;end;
 begin perform 1 from private.contact_rate_limits;raise exception 'Rate counters exposed';exception when insufficient_privilege then null;end;
 assert not has_schema_privilege('anon','private','usage'),'Private schema exposed';
end $$;
reset role;
do $$ begin
 assert (select count(*) from public.contact_messages)=3,'Honeypot/invalid/rate-limited message stored';
 assert not exists(select 1 from private.contact_rate_limits where bucket like '%@%'),'Raw email in counters';
end $$;
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000002',true);
set local role authenticated;
do $$ begin
 assert (select count(*) from public.contact_messages)=0,'Contributor inbox leak';
 update public.contact_messages set read_at=now();assert not found,'Contributor mark-read allowed';
 delete from public.contact_messages;assert not found,'Contributor delete allowed';
end $$;
reset role;
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $$ begin
 assert (select count(*) from public.contact_messages)=3,'Admin inbox unavailable';
 update public.contact_messages set read_at=now();assert found,'Admin mark-read failed';
 assert (select count(*) from public.contact_messages where read_at is null)=0,'Read state not saved';
 begin update public.contact_messages set message='Tampered by admin';raise exception 'Message body mutable';exception when insufficient_privilege then null;end;
 begin insert into public.contact_messages(name,email,topic,message) values('Bypass','bypass@example.test','other','Bypass the validator.');raise exception 'Admin direct insert';exception when insufficient_privilege then null;end;
 delete from public.contact_messages;assert found,'Admin deletion failed';
end $$;
reset role;
-- Counters survive deletion, so removing handled messages cannot reset limits.
set local role service_role;
do $$ declare i integer; begin
 assert public.send_contact_message('Visitor','visitor@example.test','question','Deletion cannot reset limits.','',4000)='rate_limited';
 for i in 1..57 loop
  assert public.send_contact_message('Visitor','visitor'||i||'@example.test','other','Test global sending limit.','',4000)='sent','Global limit early';
 end loop;
 assert public.send_contact_message('Visitor','next@example.test','other','Global limit should apply.','',4000)='rate_limited','Global limit bypassed';
end $$;
reset role;
-- Expired counters are cleaned during a later submission.
update private.contact_rate_limits set window_start=window_start-interval '3 hours';
set local role service_role;
do $$ begin
 assert public.send_contact_message('Visitor','visitor@example.test','question','A new hour can accept messages.','',4000)='sent';
end $$;
reset role;
do $$ begin
 assert not exists(select 1 from private.contact_rate_limits where window_start<date_trunc('hour',now())-interval '1 hour'),'Counter cleanup failed';
end $$;
rollback;
