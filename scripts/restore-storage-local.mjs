// Restore rehearsal ONLY: remote URLs are refused. Does not touch production.
import { createClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";
import { verifyBackup } from "./backup-storage.mjs";
const directory = resolve(process.argv[2] ?? "");
const url = new URL(process.env.CN_LOCAL_URL ?? "http://127.0.0.1:54321");
if (
  !process.argv[2] ||
  !["127.0.0.1", "localhost"].includes(url.hostname) ||
  url.protocol !== "http:" ||
  url.port !== "54321"
)
  throw Error(
    "Restore is restricted to the local Supabase endpoint http://127.0.0.1:54321",
  );
const key = process.env.CN_LOCAL_SERVICE_KEY;
if (!key)
  throw Error("Set CN_LOCAL_SERVICE_KEY to the LOCAL stack service-role key");
const manifest = await verifyBackup(directory),
  db = createClient(url.href, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
const buckets = await db.storage.listBuckets();
if (buckets.error) throw Error("Local Storage unavailable");
for (const b of manifest.buckets) {
  const options = {
    public: b.public,
    fileSizeLimit: b.file_size_limit ?? undefined,
    allowedMimeTypes: b.allowed_mime_types ?? undefined,
  };
  const existing = buckets.data.find((x) => x.id === b.id);
  const result = existing
    ? await db.storage.updateBucket(b.id, options)
    : await db.storage.createBucket(b.id, options);
  if (result.error) throw Error("Local bucket setup failed");
}
for (const item of manifest.objects) {
  const bytes = await readFile(join(directory, "objects", item.file));
  const uploaded = await db.storage
    .from(item.bucket)
    .upload(item.path, bytes, { contentType: item.contentType, upsert: true });
  if (uploaded.error) throw Error("Local upload failed");
  const downloaded = await db.storage.from(item.bucket).download(item.path);
  if (downloaded.error || !downloaded.data)
    throw Error("Local restore verification failed");
  const actual = new Uint8Array(await downloaded.data.arrayBuffer());
  if (createHash("sha256").update(actual).digest("hex") !== item.sha256)
    throw Error("Local restored bytes differ");
}
console.log(
  `Local restore verified: ${manifest.objects.length} files with matching SHA-256 hashes.`,
);
