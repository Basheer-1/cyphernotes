#!/usr/bin/env bash
# Linux: read-only production exports, then a disposable LOCAL restore rehearsal.
# Run from any directory: bash scripts/verify-production-backup.sh
set -euo pipefail
umask 077
CN_SOURCE_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$CN_SOURCE_DIR"
for executable in node npm npx docker; do
  command -v "$executable" >/dev/null || { echo "Install $executable, then rerun this command." >&2; exit 1; }
done
docker info >/dev/null 2>&1 || { echo 'Start Docker (and ensure your user can run docker), then rerun.' >&2; exit 1; }
[[ "$(uname -s)" == Linux ]] || { echo 'This helper uses Linux Docker host networking; use the cross-platform guide instead.' >&2; exit 1; }
[[ "$(node -p 'Number(process.versions.node.split(".")[0])>=24')" == true ]] || { echo 'Use Node 24 or newer.' >&2; exit 1; }
[[ -d node_modules/@supabase/supabase-js ]] || npm ci
npx --yes supabase@3.1.0 --version >/dev/null
docker pull postgres:17 >/dev/null
CN_BACKUP_DIR="$(mktemp -d "$HOME/cyphernotes-backup-XXXXXXXX")"
CN_REHEARSAL_DIR="$(mktemp -d)"
CN_REHEARSAL_ID="cn-backup-$(basename "$CN_REHEARSAL_DIR" | tr -cd 'A-Za-z0-9')"
CN_REHEARSAL_STARTED=false
CN_VERIFIED=false
cleanup() {
  unset CN_DATABASE_URL CN_BACKUP_SERVICE_KEY CN_LOCAL_SERVICE_KEY
  if [[ "$CN_REHEARSAL_STARTED" == true ]]; then
    npx --yes supabase@3.1.0 stop --workdir "$CN_REHEARSAL_DIR" --project-id "$CN_REHEARSAL_ID" --no-backup >"$CN_BACKUP_DIR/local-cleanup.log" 2>&1 || true
  fi
  rm -rf -- "$CN_REHEARSAL_DIR"
  if [[ "$CN_VERIFIED" != true ]]; then
    printf '\nNOT VERIFIED. Backup directory: %s\nKeep it private; do not publish yet. See the private logs for the failed step.\n' "$CN_BACKUP_DIR" >&2
  fi
}
trap cleanup EXIT
printf 'Keep staff uploads/publishing/deletions paused during this run.\nBackup directory: %s\n' "$CN_BACKUP_DIR"
read -rsp 'Production Session-pooler database URL (port 5432, hidden): ' CN_DATABASE_URL
printf '\n'
export CN_DATABASE_URL
node --input-type=module - <<'JS'
const u=new URL(process.env.CN_DATABASE_URL);
const ref='qwfofzydcypusgylukdr';
if(!['postgres:','postgresql:'].includes(u.protocol)||u.port!=='5432'||!u.password||!(u.hostname===`db.${ref}.supabase.co`||(u.hostname.endsWith('.pooler.supabase.com')&&decodeURIComponent(u.username)===`postgres.${ref}`)))throw Error('Use the production project Connect → Session pooler URL, with its existing password URL-encoded and port 5432.');
JS
# No database credentials enter source files or stdout.
docker run --rm -i --network host --env CN_DATABASE_URL postgres:17 sh -c 'exec psql --no-psqlrc -qAt --set ON_ERROR_STOP=1 --dbname "$CN_DATABASE_URL"' < scripts/backup-inventory.sql > "$CN_BACKUP_DIR/inventory-before.txt" 2> "$CN_BACKUP_DIR/inventory-error.log"
printf 'Exporting database/Auth…\n'
npx --yes supabase@3.1.0 db dump --remote="$CN_DATABASE_URL" -f "$CN_BACKUP_DIR/roles.sql" --role-only > "$CN_BACKUP_DIR/export.log" 2>&1
npx --yes supabase@3.1.0 db dump --remote="$CN_DATABASE_URL" -f "$CN_BACKUP_DIR/schema.sql" >> "$CN_BACKUP_DIR/export.log" 2>&1
npx --yes supabase@3.1.0 db dump --remote="$CN_DATABASE_URL" -f "$CN_BACKUP_DIR/data.sql" --use-copy --data-only -x storage.buckets_vectors -x storage.vector_indexes >> "$CN_BACKUP_DIR/export.log" 2>&1
unset CN_DATABASE_URL
export CN_BACKUP_URL='https://qwfofzydcypusgylukdr.supabase.co'
read -rsp 'Same project service-role key for Storage export (hidden): ' CN_BACKUP_SERVICE_KEY
printf '\n'
export CN_BACKUP_SERVICE_KEY
node scripts/backup-storage.mjs "$CN_BACKUP_DIR/storage"
unset CN_BACKUP_SERVICE_KEY CN_BACKUP_URL
printf 'Restoring into a new disposable LOCAL stack (first run downloads Docker images)…\n'
npx --yes supabase@3.1.0 init --workdir "$CN_REHEARSAL_DIR" > "$CN_BACKUP_DIR/local-init.log" 2>&1
sed -i "s/^project_id = .*/project_id = \"$CN_REHEARSAL_ID\"/" "$CN_REHEARSAL_DIR/supabase/config.toml"
CN_REHEARSAL_STARTED=true
npx --yes supabase@3.1.0 start --workdir "$CN_REHEARSAL_DIR" > "$CN_BACKUP_DIR/local-start.log" 2>&1
docker run --rm --network host --mount "type=bind,source=$CN_BACKUP_DIR,target=/backup,readonly" postgres:17 psql --no-psqlrc --single-transaction --set ON_ERROR_STOP=1 --file /backup/roles.sql --file /backup/schema.sql --command 'SET session_replication_role = replica' --file /backup/data.sql --dbname 'postgresql://postgres:postgres@127.0.0.1:54322/postgres' > "$CN_BACKUP_DIR/local-restore.log" 2>&1
docker run --rm -i --network host postgres:17 psql --no-psqlrc -qAt --set ON_ERROR_STOP=1 --dbname 'postgresql://postgres:postgres@127.0.0.1:54322/postgres' < scripts/backup-inventory.sql > "$CN_BACKUP_DIR/inventory-restored.txt" 2>> "$CN_BACKUP_DIR/local-restore.log"
cmp -s "$CN_BACKUP_DIR/inventory-before.txt" "$CN_BACKUP_DIR/inventory-restored.txt" || { echo 'Source/restored inventories differ. Do not publish. Keep writes quiet and inspect the private inventory files.' >&2; exit 1; }
# Obtain only the new LOCAL stack key; never print or save it.
export CN_REHEARSAL_DIR CN_BACKUP_DIR
node --input-type=module - <<'JS'
import {execFileSync} from 'node:child_process';
const raw=execFileSync('npx',['--yes','supabase@3.1.0','status','--workdir',process.env.CN_REHEARSAL_DIR,'-o','json'],{encoding:'utf8',stdio:['ignore','pipe','ignore']});
const status=JSON.parse(raw);
if(typeof status.SERVICE_ROLE_KEY!=='string'||!status.SERVICE_ROLE_KEY)throw Error('Local service-role key unavailable; backup is not verified.');
execFileSync(process.execPath,['scripts/restore-storage-local.mjs',`${process.env.CN_BACKUP_DIR}/storage`],{env:{...process.env,CN_LOCAL_URL:'http://127.0.0.1:54321',CN_LOCAL_SERVICE_KEY:status.SERVICE_ROLE_KEY},stdio:'inherit'});
JS
node scripts/backup-storage.mjs --verify "$CN_BACKUP_DIR/storage"
sha256sum "$CN_BACKUP_DIR/roles.sql" "$CN_BACKUP_DIR/schema.sql" "$CN_BACKUP_DIR/data.sql" > "$CN_BACKUP_DIR/database.sha256"
sha256sum -c "$CN_BACKUP_DIR/database.sha256" >/dev/null
CN_VERIFIED=true
printf 'BACKUP VERIFIED — database/Auth restored locally, original counts/ownership/bindings matched, all Storage bytes restored with matching hashes.\nVerified at: %s\nPrivate backup: %s\n' "$(date -u +%FT%TZ)" "$CN_BACKUP_DIR" | tee "$CN_BACKUP_DIR/VERIFIED.txt"
