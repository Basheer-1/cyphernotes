# Backup verification and publishing this update

The feature branch does not change production. Do not apply its migration or deploy its Edge/frontend code until the backup below is verified. No new credentials or paid plan are needed for the application: avatar-media reuses the existing server-only STUDENT_BROKER_KEY. Never put real backups or credentials in GitHub or chat.

## Fastest path on Linux

With Node 24+ and Docker running, update your checkout to the feature branch and run:

```bash
bash scripts/verify-production-backup.sh
```

The helper prompts locally (hidden input) for the production Session-pooler URL and service-role key, exports database/Auth and Storage, restores both into a new disposable local Supabase stack, compares the original inventory/bindings and every Storage hash, then removes only its disposable local stack. It never applies a production migration or writes production data. No local `psql` installation is needed; PostgreSQL 17 runs in Docker.

Only a successful end-to-end run prints **BACKUP VERIFIED** and writes a private `VERIFIED.txt`. Otherwise it explicitly reports **NOT VERIFIED** and preserves private diagnostics. This helper has been syntax-checked and its prerequisite failure was checked here; a real export/restore has not been run in the agent environment, which lacks Docker and the required credentials. The longer manual procedure below remains available.

## What Free includes

Supabase recommends off-site CLI exports for Free projects; downloadable scheduled backups/PITR are not a Free-plan recovery procedure. A database dump includes Auth data and Storage metadata, but **does not contain PDF/image bytes**. Export both database and Storage. Dashboard table CSV exports alone omit functions, policies, identities and relationships.

Official references, checked 10 November 2026:

- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore
- https://supabase.com/changelog/supabase-cli-v3

## 1. Take a private backup on your own computer

Prerequisites: Node 24, Docker running, PostgreSQL 17 `psql`, this feature branch checked out and `npm ci`. Use a fresh private directory **outside the repository**, on an encrypted drive. Keep staff uploads, publishing and deletions paused while capturing the database and Storage. These commands read production; they do not change its database/Auth/Storage. Retain the previous backup too.

From your feature-branch checkout, in Bash:

```bash
umask 077
CN_BACKUP_DIR="$HOME/cyphernotes-backup-$(date +%Y%m%d-%H%M%S)"
mkdir -m 700 "$CN_BACKUP_DIR"
read -rsp 'Production database connection URL (hidden): ' CN_DATABASE_URL
printf '\n'
export CN_DATABASE_URL
psql --no-psqlrc --set ON_ERROR_STOP=1 --tuples-only --no-align --dbname "$CN_DATABASE_URL" --file scripts/backup-inventory.sql > "$CN_BACKUP_DIR/inventory-before.txt"
npx --yes supabase@3.1.0 db dump --help
npx --yes supabase@3.1.0 db dump --remote="$CN_DATABASE_URL" -f "$CN_BACKUP_DIR/roles.sql" --role-only
npx --yes supabase@3.1.0 db dump --remote="$CN_DATABASE_URL" -f "$CN_BACKUP_DIR/schema.sql"
npx --yes supabase@3.1.0 db dump --remote="$CN_DATABASE_URL" -f "$CN_BACKUP_DIR/data.sql" --use-copy --data-only -x storage.buckets_vectors -x storage.vector_indexes
unset CN_DATABASE_URL
export CN_BACKUP_URL='https://qwfofzydcypusgylukdr.supabase.co'
read -rsp 'Production service-role key for read-only Storage export (hidden): ' CN_BACKUP_SERVICE_KEY
printf '\n'
export CN_BACKUP_SERVICE_KEY
node scripts/backup-storage.mjs "$CN_BACKUP_DIR/storage"
unset CN_BACKUP_SERVICE_KEY CN_BACKUP_URL
node scripts/backup-storage.mjs --verify "$CN_BACKUP_DIR/storage"
sha256sum "$CN_BACKUP_DIR/roles.sql" "$CN_BACKUP_DIR/schema.sql" "$CN_BACKUP_DIR/data.sql" > "$CN_BACKUP_DIR/database.sha256"
sha256sum -c "$CN_BACKUP_DIR/database.sha256"
```

Get the connection URL from Supabase → **Connect → Session pooler**, port **5432**, if your connection has no IPv6. Use the existing database password; do not rotate it just to perform this backup. URL-encode special characters in the password. Use the service-role key privately from the same project's API settings; it is not the publishable key. Do not use `--debug` or paste either value into chat. The URL reaches the CLI process as an argument on your own machine; run on a trusted single-user computer.

Run each export to successful completion; stop if any command fails. The CLI v3 flags above were checked with `--help`; a dry-run with a **synthetic localhost URL** confirmed the data export includes `auth`, `storage` and `private`, excluding only managed migration internals. Do not add schema filters that remove Auth/private data. If your project uses encrypted Vault secrets/column encryption, additionally follow the official encryption-root-key steps before relying on a restore. Keep Edge secrets, SMTP/Turnstile settings and Vercel environment configuration recoverable in your private password manager; SQL/Storage exports do not back up dashboard configuration.

## 2. Prove it can restore, locally

A checksum proves files are intact, not that a database restores. Use a **disposable local Supabase stack** with an empty application schema (Docker, CLI 3.1.0). Keep email local; never connect the rehearsal to real SMTP or production keys. Preserve the dump and logs privately; they contain student/Auth data. Do not use the real production connection URL in a restore command.

In a new empty directory outside this repository:

```bash
npx --yes supabase@3.1.0 init
npx --yes supabase@3.1.0 start
```

Follow the official CLI restore sequence on the **local** PostgreSQL endpoint shown by `supabase status`, typically:

```bash
psql --single-transaction --set ON_ERROR_STOP=1 \
  --file "$CN_BACKUP_DIR/roles.sql" \
  --file "$CN_BACKUP_DIR/schema.sql" \
  --command 'SET session_replication_role = replica' \
  --file "$CN_BACKUP_DIR/data.sql" \
  --dbname 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
```

From the feature checkout, compare the restored aggregate inventory:

```bash
psql --no-psqlrc --set ON_ERROR_STOP=1 --tuples-only --no-align \
  --dbname 'postgresql://postgres:postgres@127.0.0.1:54322/postgres' \
  --file scripts/backup-inventory.sql > "$CN_BACKUP_DIR/inventory-restored.txt"
diff -u "$CN_BACKUP_DIR/inventory-before.txt" "$CN_BACKUP_DIR/inventory-restored.txt"
```

Do not continue past restore errors. If installed platform extensions/role versions differ, use a compatible local Supabase version and the official restore guide; do not delete production data, edit away errors or weaken policies. The empty local stack already provides the managed Auth/Storage tables. The CLI schema dump intentionally excludes their platform-owned DDL while the data dump restores their contents.

Record pre-backup counts in a private note and compare the restored local database: `auth.users`, `private.approved_students`, `private.student_identities`, `public.staff_members`, `public.notes`, `public.note_files`, `public.note_pages`, `public.contact_messages`, and `storage.objects`, plus the exact note-to-owner and student-to-Auth bindings. Do not rely on old report counts. Query counts only; do not print student names/emails or password hashes. Confirm both existing buckets remain private.

From the feature checkout, restore and verify every Storage object against its checksum using the local stack's **local service-role key**:

```bash
export CN_LOCAL_URL='http://127.0.0.1:54321'
read -rsp 'LOCAL Supabase service-role key (hidden): ' CN_LOCAL_SERVICE_KEY
printf '\n'
export CN_LOCAL_SERVICE_KEY
node scripts/restore-storage-local.mjs "$CN_BACKUP_DIR/storage"
unset CN_LOCAL_SERVICE_KEY CN_LOCAL_URL
```

This helper refuses remote URLs, uploads only to localhost and verifies each restored object's SHA-256. Open one original PDF and a rendered page from the local restore. Keep the encrypted backup and a second private copy. Destroy the disposable rehearsal once verification is recorded. A new hosted paid project or database branch is unnecessary.

**Tell me only:** backup date/time, all three SQL exports succeeded, local restore succeeded, counts/bindings match, and Storage file hashes/opened PDF passed. Do not upload the backup or secrets.

## 3. Safely publish after verification and explicit authorization

1. Refresh `main` and the feature branch. Resolve any newer changes without overwriting them. Verify the live production Supabase project ref from its deployment configuration before any hosted write.
2. Record current production deployment and private aggregate counts/binding hashes. Apply only `supabase/migrations/20261110092559_contributor_experience.sql`, in its transaction. It is additive: no Auth-user merge, roster update, note/file deletion, or legacy admin migration. Compare original data/ownership hashes afterwards.
3. Deploy `student-auth` (existing handler, now using the compatible SQL), updated `note-media`, and new `avatar-media` with existing secrets and `verify_jwt=false` as declared in config. The new avatar handler independently requires the broker secret **and** native Auth/live database authorization. Keep private buckets and deployment protection.
4. Build a protected Vercel preview of this feature with the correct environment, then verify a synthetic verified student's apply → admin review → approve → existing OTP → own draft → revoke flow, photo upload/change/remove and directory counts. Never test by merging real Auth IDs or editing real student records. A real OTP/mail delivery test and actual Supabase Storage/Edge integration remain publishing checks; local tests do not claim those passed.
5. Merge only after essential checks and protected-preview checks pass. Deploy/promote to the existing production Vercel project. Confirm `/verify`, `/contributors`, `/profile`, `/profile/contribute`, `/staff`, `/admin/contributors` and protected photo routes. Preview/Git-branch protection remains enabled.

## Rollback

Retain the prior Vercel deployment. If the new frontend fails, promote the prior compatible build and retain the additive schema/data. Do not drop application history, avatar profiles or the new source column: new approvals may already depend on them. Keep SQL fixes forward-only and reviewed. If a confirmed database restore becomes necessary, stop writes, assess changes since the snapshot, obtain explicit restore authorization and reconcile later records rather than blindly replacing production. Never disable RLS, expose PDFs, delete identities, or reset email bindings as rollback.

Local validation includes ESLint, app/Edge TypeScript, production build, existing auth/student/media/notes regression suites, synthetic PostgreSQL RLS/OTP/ownership/ranking tests, photo decoder/broker tests and secret scanning. Full hosted behavior must be verified only after backups and publishing authorization. No production migration, Auth change or deployment was performed by this feature-branch implementation.
