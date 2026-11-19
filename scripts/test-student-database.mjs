// Only local PGlite. No network, credentials or real student data.
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
const db = new PGlite();
await db.exec(`create role anon nologin;create role authenticated nologin;create role service_role nologin bypassrls;
create schema auth;create table auth.users(id uuid primary key,email text,banned_until timestamptz,encrypted_password text);create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id),not_after timestamptz,created_at timestamptz default now(),updated_at timestamptz default now(),user_agent text);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
grant usage on schema auth to anon,authenticated;grant execute on function auth.uid(),auth.jwt() to anon,authenticated;
create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid() primary key,bucket_id text references storage.buckets(id),name text,metadata jsonb default '{}'::jsonb);
alter table storage.objects enable row level security;grant usage on schema storage to anon,authenticated;grant select,insert,update,delete on storage.objects to anon,authenticated;

-- PGlite stand-ins for Supabase-hosted extensions. Local tests never send requests.
create schema cron; create table cron.job(jobname text primary key);
create function cron.schedule(p_name text,p_schedule text,p_command text)
 returns bigint language plpgsql as $cron$ begin
 insert into cron.job(jobname) values(p_name) on conflict(jobname) do nothing;
 return 1; end $cron$;
create function cron.unschedule(p_name text) returns boolean language plpgsql as $cron$
 begin delete from cron.job where jobname=p_name;return true; end $cron$;
create schema vault;
create table vault.decrypted_secrets(name text primary key,decrypted_secret text);
create function vault.create_secret(p_secret text,p_name text,p_description text)
 returns uuid language plpgsql as $vault$ begin
 insert into vault.decrypted_secrets(name,decrypted_secret) values(p_name,p_secret)
 on conflict(name) do nothing;return gen_random_uuid();end $vault$;
-- Deterministic-shape random bytes shim for test fixtures only; hosted pgcrypto is unaffected.
create function gen_random_bytes(n integer) returns bytea language sql volatile as $bytes$
 select decode(substr(repeat(md5(random()::text), greatest(1,ceil(n / 16.0)::integer)),1,n * 2),'hex') $bytes$;
create schema extensions; create schema net;
create function net.http_post(url text,body jsonb,headers jsonb,timeout_milliseconds integer)
 returns bigint language sql as $net$ select 1::bigint $net$;
`);
try {
  for (const name of (await readdir("supabase/migrations"))
    .filter((x) => x.endsWith(".sql"))
    .sort()) {
    // The security gate is activated after the legacy OTP regression fixtures,
    // matching the real no-interruption rollout (install primitives, deploy, gate).
    if (name.endsWith("_enforce_student_password_access.sql")) continue;
    if (name.endsWith("_enforce_live_staff_sessions.sql")) continue;
    if (name.endsWith("_university_admin_permissions.sql")) continue;
    if (name.endsWith("_student_self_registration.sql")) {
      await db.exec(await readFile("supabase/tests/students.sql", "utf8"));
      console.log("PASS historical registered-email policy");
    }
    // pg_cron runs on hosted Supabase, not in the embedded PGlite test engine.
    const migration = await readFile("supabase/migrations/" + name, "utf8");
    await db.exec(name.endsWith("_provisional_student_card_verification.sql")
      ? migration.slice(0, migration.indexOf("create extension if not exists pg_cron")) + "commit;"
      : migration.replace("create extension if not exists pg_net with schema extensions;", ""));
    console.log("PASS " + name);
  }
  await db.exec(
    await readFile("supabase/tests/student-self-registration.sql", "utf8"),
  );
  await db.exec(await readFile("supabase/tests/student-contact.sql", "utf8"));
  console.log(
    "PASS student Contact identity, session, revocation, service-only grants and shared rate limits",
  );
  await db.exec(await readFile("supabase/tests/final-ui.sql", "utf8"));
  console.log(
    "PASS own-profile privacy, lecturer search/filter, timestamp and legacy compatibility",
  );
  await db.exec(await readFile("supabase/tests/contributors.sql", "utf8"));
  console.log(
    "PASS contributor decisions, OTP continuity, revocation, draft ownership, private photos and rankings",
  );
  await db.exec(await readFile("supabase/tests/identity-upgrade.sql", "utf8"));
  console.log("PASS identity upgrade: verified-only community/contributors, resubmission, notifications, clean release");
  await db.exec(await readFile("supabase/tests/contributor-phone.sql", "utf8"));
  console.log("PASS contributor contact phone uniqueness and preserved application history");
  await db.exec(await readFile("supabase/tests/support.sql", "utf8"));
  console.log("PASS optional support privacy, bank-confirmed claims, admin-only verification and public opt-in wall");
  await db.exec(await readFile("supabase/tests/forum.sql", "utf8"));
  console.log(
    "PASS forum permissions, moderation, cooldowns and OTP-proven staff rebinding",
  );
  await db.exec(await readFile("supabase/tests/security-definer-negative.sql", "utf8"));
  console.log("PASS anonymous/unauthorized authenticated access denied across 6 admin RPCs, upload and forum posting");
  // Concurrent caller promises are serialized by this single-engine PostgreSQL
  // harness. They prove one winner/no overwrite, not multi-process lock load.
  await db.exec(`insert into auth.users(id,email) values('e1000000-0000-4000-8000-000000000001','race-one@example.com'),('e1000000-0000-4000-8000-000000000002','race-two@example.com');
  insert into auth.sessions(id,user_id) values('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001'),('e2000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000002');
  insert into private.approved_students(student_id,student_name) values('RACE-ONE','Synthetic Race Student');
  insert into private.student_challenges(id,student_id,lookup_key,registered_email,attempts) values('e3000000-0000-4000-8000-000000000001','RACE-ONE','race-one','race-one@example.com',1),('e3000000-0000-4000-8000-000000000002','RACE-ONE','race-two','race-two@example.com',1);`);
  const races = await Promise.all(
    [1, 2].map((n) =>
      db.query(
        `select public.complete_student_challenge('e3000000-0000-4000-8000-00000000000${n}','e1000000-0000-4000-8000-00000000000${n}','e2000000-0000-4000-8000-00000000000${n}') as won`,
      ),
    ),
  );
  if (races.filter((r) => r.rows[0].won === true).length !== 1)
    throw new Error("Concurrent claims did not produce exactly one winner");
  console.log(
    "PASS simultaneous claim requests: exactly one winner (serialized PGlite engine)",
  );
  // Activate the enrollment gate only after all historical OTP fixture checks.
  // Prove an existing verified student's reader access is blocked until Supabase
  // Auth actually changes their credential and the database trigger records it.
  await db.exec(await readFile("supabase/migrations/20261119104000_enforce_student_password_access.sql", "utf8"));
  await db.exec(`do $test$
  declare uid uuid; sid uuid;
  begin
    select d.auth_user_id into uid from private.approved_students d
      where d.student_id='RACE-ONE';
    if uid is null then raise exception 'No race student to test'; end if;
    select s.session_id into sid from private.student_sessions s where s.user_id=uid limit 1;
    if sid is null then raise exception 'No session for password test'; end if;
    update private.approved_students set verification_status='verified',email_verified_at=now(),student_card_verified_at=now()
      where student_id='RACE-ONE';
    perform set_config('request.jwt.claim.sub',uid::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('session_id',sid)::text,true);
    if private.is_student() then raise exception 'Passwordless student bypassed reader gate';end if;
    update auth.users set encrypted_password='fixture-only-hashed-password'
      where id=uid;
    if not private.is_student() then raise exception 'Credential-change enrollment did not restore access';end if;
    if public.student_password_setup_required() then raise exception 'Setup remains required after password change';end if;
  end $test$;`);
  console.log("PASS password enrollment blocks direct reader access until a real Auth credential-change event");
  // Historical fixtures above intentionally use synthetic admin sessions.
  // Apply the strict production gate afterwards and test an actual live
  // legacy administrator's session and the four-device ceiling.
  await db.exec(await readFile("supabase/migrations/20261119151000_enforce_live_staff_sessions.sql", "utf8"));
  await db.exec(`insert into auth.users(id,email) values
    ('f1000000-0000-4000-8000-000000000001','test-council@example.com');
  insert into public.staff_members(user_id,role,source) values
    ('f1000000-0000-4000-8000-000000000001','admin','legacy');
  insert into auth.sessions(id,user_id,user_agent) values
    ('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','Test Android Browser');
  do $test$
  begin
    perform set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
    perform set_config('request.jwt.claims','{"session_id":"f2000000-0000-4000-8000-000000000001"}',true);
    if not private.is_admin() then raise exception 'Active admin session denied';end if;
    if jsonb_array_length(public.my_active_devices())<>1 then raise exception 'Own devices mismatch';end if;
    insert into auth.sessions(id,user_id) values
      ('f2000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000001'),
      ('f2000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000001'),
      ('f2000000-0000-4000-8000-000000000004','f1000000-0000-4000-8000-000000000001');
    begin
      insert into auth.sessions(id,user_id) values
      ('f2000000-0000-4000-8000-000000000005','f1000000-0000-4000-8000-000000000001');
      raise exception 'Fifth device was allowed';
    exception when check_violation then null;
    end;
    if not public.remove_my_device('f2000000-0000-4000-8000-000000000002') then
      raise exception 'Manual revocation rejected';end if;
    if public.remove_my_device('f2000000-0000-4000-8000-000000000001') then
      raise exception 'Current-device self-revocation allowed';end if;
    if (select count(*) from auth.sessions where user_id='f1000000-0000-4000-8000-000000000001')<>3 then
      raise exception 'Session count incorrect after revocation';end if;
    delete from auth.sessions where id='f2000000-0000-4000-8000-000000000001';
    if private.is_admin() then raise exception 'Deleted admin session retained access';end if;
  end $test$;`);
  console.log("PASS Council live-session permission checks, device removal, and four-device limit");
  // Two already-created Council identities are preserved and upgraded in place;
  // their permissions must not include owner-level student and finance controls.
  await db.exec(`insert into auth.users(id,email) values
    ('f3000000-0000-4000-8000-000000000001','council-admin-01@accounts.smiunotes.com'),
    ('f3000000-0000-4000-8000-000000000002','council-admin-02@accounts.smiunotes.com');
  insert into private.admin_login_ids(login_id,user_id) values
    ('COUNCIL-ADMIN-01','f3000000-0000-4000-8000-000000000001'),
    ('COUNCIL-ADMIN-02','f3000000-0000-4000-8000-000000000002');
  insert into auth.sessions(id,user_id) values
    ('f4000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001'),
    ('f4000000-0000-4000-8000-000000000002','f3000000-0000-4000-8000-000000000002');`);
  await db.exec(await readFile("supabase/migrations/20261119160000_university_admin_permissions.sql", "utf8"));
  await db.exec(`do $test$
  declare u uuid;
  begin
    select user_id into u from private.admin_login_ids where login_id='COUNCIL-ADMIN-01';
    perform set_config('request.jwt.claim.sub',u::text,true);
    perform set_config('request.jwt.claims','{"session_id":"f4000000-0000-4000-8000-000000000001"}',true);
    if private.is_admin() then raise exception 'Council has full admin permission';end if;
    if not private.is_content_admin() then raise exception 'Council editorial access missing';end if;
    if (select role from public.staff_members where user_id=u)<>'university_admin' then
      raise exception 'Council role was not upgraded';end if;
    if not private.is_staff() then raise exception 'Council lost staff membership';end if;
    begin
      perform public.admin_student_recovery_queue();
      raise exception 'Council accessed student recovery';
    exception when insufficient_privilege then null;
    end;
    if (select count(*) from public.staff_members where role='admin')<>0 then
      -- Historical fixtures do not retain a live full admin account after
      -- the earlier revocation test; none may be created by Council migration.
      raise exception 'Full admin role unexpectedly reassigned';end if;
  end $test$;`);
  console.log("PASS Council editorial access enabled; full admin/student recovery denied");


  console.log(
    "PASS student access, OTP budgets, revocation, RLS and private storage",
  );
} catch (e) {
  console.error("FAIL student database:", e.message, e.where ?? "");
  process.exitCode = 1;
} finally {
  await db.close();
}

