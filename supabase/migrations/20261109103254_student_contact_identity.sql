-- Additive: historical public support messages remain intact with null identity/subject.
begin;
alter table public.contact_messages drop constraint contact_messages_name_check;
alter table public.contact_messages add constraint contact_messages_name_check check(char_length(name) between 1 and 160 and name !~ '[[:cntrl:]]');
alter table public.contact_messages
 add column subject text check(subject is null or (char_length(btrim(subject)) between 3 and 160 and subject !~ '[[:cntrl:]]')),
 add column student_id text;
create function private.accept_student_contact_message(p_name text,p_email text,p_topic text,p_message text,p_website text,p_elapsed_ms integer,p_subject text,p_student_id text)
returns text language plpgsql security definer set search_path='' as $$
declare hour_start timestamptz:=date_trunc('hour',now());email_bucket text;email_count integer;total_count integer;
begin
 if p_subject is null or char_length(btrim(p_subject)) not between 3 and 160 or p_subject ~ '[[:cntrl:]]' then return 'invalid'; end if;
 if coalesce(p_website,'')<>'' then return 'sent'; end if;
 if p_name is null or char_length(btrim(p_name)) not between 1 and 160 or p_name ~ '[[:cntrl:]]'
   or p_email is null or char_length(p_email)>254 or p_email ~ '[[:cntrl:]]' or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
   or p_topic is null or p_topic not in ('question','correction','contribution','copyright','privacy','other')
   or p_message is null or char_length(btrim(p_message)) not between 10 and 4000
   or p_message ~ '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]'
   or p_elapsed_ms is null or p_elapsed_ms not between 3000 and 86400000 then return 'invalid'; end if;
 -- Serialize the small counter/insert transaction, including across app instances.
 perform pg_advisory_xact_lock(74609921);
 delete from private.contact_rate_limits where window_start<hour_start-interval '1 hour';
 email_bucket:='email:'||md5(lower(btrim(p_email)));
 select accepted into email_count from private.contact_rate_limits where bucket=email_bucket and window_start=hour_start;
 select accepted into total_count from private.contact_rate_limits where bucket='global' and window_start=hour_start;
 if coalesce(email_count,0)>=3 or coalesce(total_count,0)>=60 then return 'rate_limited'; end if;
 insert into private.contact_rate_limits(bucket,window_start,accepted) values(email_bucket,hour_start,1),('global',hour_start,1)
 on conflict(bucket,window_start) do update set accepted=private.contact_rate_limits.accepted+1;
 insert into public.contact_messages(name,email,topic,message,subject,student_id) values(btrim(p_name),lower(btrim(p_email)),p_topic,btrim(p_message),btrim(p_subject),p_student_id);
 return 'sent';
end;
$$;
revoke all on function private.accept_student_contact_message(text,text,text,text,text,integer,text,text) from public,anon,authenticated;
-- Service-only: the Turnstile-verifying Edge Function independently validates Auth
-- user and signed session claims. Neither identifier is accepted from the body.
create function public.send_student_contact_message(p_user_id uuid,p_session_id uuid,p_topic text,p_subject text,p_message text,p_elapsed_ms integer)
returns text language plpgsql security definer set search_path='' as $$
declare d private.approved_students;
begin
 select s.* into d from private.approved_students s
 join private.student_identities i on i.student_id=s.student_id and i.user_id=s.auth_user_id
 join auth.users u on u.id=i.user_id and lower(u.email)=s.verified_email
 join private.student_sessions g on g.user_id=u.id
 join auth.sessions a on a.id=g.session_id and a.user_id=u.id
 where u.id=p_user_id and g.session_id=p_session_id
 and (u.banned_until is null or u.banned_until<=now()) and s.active and s.account_status='active' and s.email_verified_at is not null
 and g.revoked_at is null and g.expires_at>now() and (a.not_after is null or a.not_after>now())
 for share of s,i,u,g,a;
 if d.student_id is null then return 'unauthorized'; end if;
 return private.accept_student_contact_message(d.student_name,d.verified_email,p_topic,p_message,'',p_elapsed_ms,p_subject,d.student_id);
end $$;
revoke all on function public.send_student_contact_message(uuid,uuid,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.send_student_contact_message(uuid,uuid,text,text,text,integer) to service_role;
commit;
