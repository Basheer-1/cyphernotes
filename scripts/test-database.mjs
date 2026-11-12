// Historical pre-student-policy regression baseline. Run test:students:db for the final access model.
// Isolated PostgreSQL smoke test. Auth/Storage schemas are minimal fixtures;
// this does not replace tests against the real Supabase services.
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
const db = new PGlite();
await db.exec(`
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
create schema storage;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid() primary key, bucket_id text references storage.buckets(id), name text);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated;
grant select,insert,update,delete on storage.objects to anon,authenticated;
`);
const migrations = (
  await readdir(new URL("../supabase/migrations/", import.meta.url))
)
  .filter(
    (name) =>
      name.endsWith(".sql") &&
      !name.endsWith("_admin_fresh_release.sql") &&
      !name.endsWith("_verified_forum_byline_backfill.sql") &&
      !name.endsWith("_reader_note_filter_facets.sql") &&
      !name.endsWith("_browse_course_code_sort.sql") &&
      !name.endsWith("_support_wall_identity_and_consent.sql") &&
      !name.endsWith("_voluntary_support_ledger.sql") &&
      !name.endsWith("_clear_member_notifications.sql") &&
      !name.endsWith("_contributor_phone_change_confirmation.sql") &&
      !name.endsWith("_unique_contributor_contact_phone.sql") &&
      !name.endsWith("_verified_forum_byline_only.sql") &&
      !name.endsWith("_identity_verification_safeguards.sql") &&
      !name.endsWith("_member_notifications.sql") &&
      !name.endsWith("_resubmission_storage_limit.sql") &&
      !name.endsWith("_provisional_forum_byline.sql") &&
      !name.endsWith("_admin_recovery_email_validation.sql") &&
      !name.endsWith("_retain_student_card_evidence.sql") &&
      !name.endsWith("_provisional_student_card_verification.sql") &&
      !name.endsWith("_contributor_no_cooldown.sql") &&
      !name.endsWith("_personal_library.sql") &&
      !name.endsWith("_public_readonly.sql") &&
      !name.endsWith("_community_forum_and_staff_otp.sql") &&
      !name.endsWith("_fix_contributor_phone.sql") &&
      !name.endsWith("_automatic_draft_credits.sql") &&
      !name.endsWith("_contributor_experience.sql") &&
      !name.endsWith("_student_access.sql") &&
      !name.endsWith("_student_self_registration.sql") &&
      !name.endsWith("_student_contact_identity.sql") &&
      !name.endsWith("_final_ui_improvements.sql"),
  )
  .sort()
  .map((name) => "migrations/" + name);
for (const file of [
  ...migrations,
  "tests/rls.sql",
  "tests/search.sql",
  "tests/contact.sql",
  "tests/production.sql",
  "tests/attribution.sql",
]) {
  try {
    await db.exec(
      await readFile(new URL("../supabase/" + file, import.meta.url), "utf8"),
    );
  } catch (error) {
    console.error("FAIL", file, error.message, error.where ?? "");
    await db.close();
    process.exit(1);
  }
  console.log("PASS " + file);
}
await db.close();
