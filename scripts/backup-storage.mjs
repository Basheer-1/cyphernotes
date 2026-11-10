// Read-only remote Storage backup. Credentials stay in environment, never files/logs.
// Usage: CN_BACKUP_URL=... CN_BACKUP_SERVICE_KEY=... node scripts/backup-storage.mjs /outside/repo/unique-directory
// Offline integrity check: node scripts/backup-storage.mjs --verify /outside/repo/directory
import { createClient } from "@supabase/supabase-js";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";
const hash = (b) => createHash("sha256").update(b).digest("hex");
export async function verifyBackup(directory) {
  const manifest = JSON.parse(
    await readFile(join(directory, "manifest.json"), "utf8"),
  );
  if (
    manifest.version !== 1 ||
    !Array.isArray(manifest.objects) ||
    !Array.isArray(manifest.buckets)
  )
    throw Error("Invalid manifest");
  const seen = new Set();
  for (const item of manifest.objects) {
    if (!/^[a-f0-9]{64}\.bin$/.test(item.file) || seen.has(item.file))
      throw Error("Invalid or duplicate local filename");
    seen.add(item.file);
    const bytes = await readFile(join(directory, "objects", item.file));
    if (bytes.length !== item.bytes || hash(bytes) !== item.sha256)
      throw Error("Backup integrity check failed");
  }
  return manifest;
}
async function main() {
  const verifying = process.argv[2] === "--verify",
    directory = resolve(process.argv[verifying ? 3 : 2] ?? "");
  if (!process.argv[verifying ? 3 : 2])
    throw Error("Supply an absolute backup directory outside the repository");
  if (verifying) {
    const m = await verifyBackup(directory);
    console.log(
      `Verified ${m.objects.length} Storage files (${m.buckets.length} buckets).`,
    );
    return;
  }
  const url = process.env.CN_BACKUP_URL,
    key = process.env.CN_BACKUP_SERVICE_KEY;
  if (!url || !key || !/^https:\/\/[^/]+\.supabase\.co$/.test(url))
    throw Error(
      "Set CN_BACKUP_URL and CN_BACKUP_SERVICE_KEY privately in your local shell",
    );
  await mkdir(directory, { mode: 0o700 });
  await mkdir(join(directory, "objects"), { mode: 0o700 });
  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const buckets = await db.storage.listBuckets();
  if (buckets.error) throw Error("Unable to list buckets");
  const manifest = {
    version: 1,
    project: new URL(url).hostname,
    startedAt: new Date().toISOString(),
    buckets: buckets.data,
    objects: [],
  };
  async function list(bucket, prefix = "") {
    const result = [];
    for (let offset = 0; ; offset += 100) {
      const { data, error } = await db.storage
        .from(bucket)
        .list(prefix, {
          limit: 100,
          offset,
          sortBy: { column: "name", order: "asc" },
        });
      if (error || !data) throw Error("Unable to enumerate Storage");
      for (const item of data) {
        const path = prefix ? `${prefix}/${item.name}` : item.name;
        if (item.id === null) result.push(...(await list(bucket, path)));
        else
          result.push({
            path,
            updatedAt: item.updated_at,
            metadata: item.metadata,
          });
      }
      if (data.length < 100) break;
    }
    return result;
  }
  for (const bucket of buckets.data) {
    const before = await list(bucket.id);
    for (const item of before) {
      const { data, error } = await db.storage
        .from(bucket.id)
        .download(item.path);
      if (error || !data) throw Error("Unable to download a Storage object");
      const bytes = new Uint8Array(await data.arrayBuffer()),
        file = hash(`${bucket.id}\0${item.path}`) + ".bin";
      await writeFile(join(directory, "objects", file), bytes, {
        mode: 0o600,
        flag: "wx",
      });
      manifest.objects.push({
        bucket: bucket.id,
        path: item.path,
        file,
        bytes: bytes.length,
        sha256: hash(bytes),
        contentType:
          data.type || item.metadata?.mimetype || "application/octet-stream",
        updatedAt: item.updatedAt,
      });
    }
    const after = await list(bucket.id);
    if (JSON.stringify(before) !== JSON.stringify(after))
      throw Error(
        "Storage changed while copying. Keep uploads/deletions paused and take a new backup.",
      );
  }
  manifest.completedAt = new Date().toISOString();
  await writeFile(
    join(directory, "manifest.json"),
    JSON.stringify(manifest, null, 2),
    { mode: 0o600, flag: "wx" },
  );
  await verifyBackup(directory);
  console.log(
    `Backed up and verified ${manifest.objects.length} Storage files. Keep this directory private.`,
  );
}
// Importing for a local fixture test never contacts any service.
if (import.meta.url === new URL(process.argv[1], "file:").href)
  main().catch(() => {
    console.error(
      "Backup failed; do not treat a partial directory as recoverable. Check local configuration and rerun into a NEW directory.",
    );
    process.exitCode = 1;
  });
