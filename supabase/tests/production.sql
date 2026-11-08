begin;
set local role anon;
do $$ begin
 begin perform public.consume_viewer_budget(gen_random_uuid(),'page');raise exception 'Anonymous budget control';exception when insufficient_privilege then null;end;
 begin perform public.send_contact_message('Test','test@example.test','other','Must verify captcha.','',4000);raise exception 'Anonymous contact bypass';exception when insufficient_privilege then null;end;
end $$;
reset role;
set local role service_role;
do $$ declare i integer; begin
 for i in 1..30 loop assert public.consume_viewer_budget('40000000-0000-4000-8000-000000000001','manifest');end loop;
 assert not public.consume_viewer_budget('40000000-0000-4000-8000-000000000001','manifest'),'Per-note cap ignored';
 for i in 1..30 loop assert public.consume_viewer_budget('40000000-0000-4000-8000-000000000002','manifest');end loop;
 assert not public.consume_viewer_budget('40000000-0000-4000-8000-000000000003','manifest'),'Global cap ignored';
 assert public.consume_viewer_budget('40000000-0000-4000-8000-000000000001','page'),'Page budget mixed with manifest';
 assert not public.consume_viewer_budget(gen_random_uuid(),'other');
 update private.viewer_rate_limits set requests=5000 where bucket='daily';
 assert not public.consume_viewer_budget(gen_random_uuid(),'page'),'Daily cap ignored';
end $$;
reset role;
rollback;
