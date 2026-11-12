-- Synthetic reservation rate-limit regression. Entire transaction rolled back.
begin;
set local role anon;
select public.reserve_support_proof_claim_v2(
 ((public.support_enabled_methods()->0->>'id')::uuid),25,
 'Quota QA','03001119988','',false,false,
 'e4833811-9cac-486c-b729-b45ce930c001.png');
select public.reserve_support_proof_claim_v2(
 ((public.support_enabled_methods()->0->>'id')::uuid),25,
 'Quota QA','03001119988','',false,false,
 'e4833811-9cac-486c-b729-b45ce930c002.png');
select public.reserve_support_proof_claim_v2(
 ((public.support_enabled_methods()->0->>'id')::uuid),25,
 'Quota QA','03001119988','',false,false,
 'e4833811-9cac-486c-b729-b45ce930c003.png');
do $test$ begin
 begin
  perform public.reserve_support_proof_claim_v2(
   ((public.support_enabled_methods()->0->>'id')::uuid),25,
   'Quota QA','03001119988','',false,false,
   'e4833811-9cac-486c-b729-b45ce930c005.png');
  raise exception 'Fourth reservation should have been rate limited';
 exception when others then
  if sqlerrm='Fourth reservation should have been rate limited' then raise;end if;
  if sqlerrm not like '%limit reached%' then raise;end if;
 end;
end $test$;
reset role;
update private.support_claims set submitted_at=now()-interval '15 minutes'
 where proof_path like 'e4833811-%';
set local role anon;
-- Expired, unfinalized reservations no longer consume the 24h quota.
select public.reserve_support_proof_claim_v2(
 ((public.support_enabled_methods()->0->>'id')::uuid),25,
 'Quota QA','03001119988','',false,false,
 'e4833811-9cac-486c-b729-b45ce930c004.png');
rollback;
