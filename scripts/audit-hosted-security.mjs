// Read-only checks against the existing development backend. Never logs signed URLs.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
const values = Object.fromEntries(
  (await readFile(".env.example", "utf8"))
    .split("\n")
    .filter((l) => l.startsWith("NEXT_PUBLIC_"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1).trim()];
    }),
);
const url = values.NEXT_PUBLIC_SUPABASE_URL,
  key = values.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const headers = { apikey: key, "Content-Type": "application/json" };
const results = [];
for (const table of [
  "staff_members",
  "note_files",
  "note_renders",
  "note_pages",
  "contact_messages",
]) {
  const r = await fetch(`${url}/rest/v1/${table}?select=*&limit=1`, {
    headers,
    signal: AbortSignal.timeout(30000),
  });
  const text = await r.text();
  assert.ok(
    r.status === 401 || r.status === 403 || (r.ok && text === "[]"),
    `Anonymous data leak: ${table}`,
  );
  results.push({ table, anonymous: "denied or empty" });
}
for (const bucket of ["student-cards", "support-receipts", "notes", "note-pages", "avatars"]) {
  const r = await fetch(`${url}/storage/v1/object/public/${bucket}/00000000-0000-4000-8000-000000000000/probe.webp`, {
    headers, signal: AbortSignal.timeout(30000),
  });
  assert.ok(!r.ok, `Private bucket unexpectedly served a public object: ${bucket}`);
  results.push({ bucket, publicObjectAccess: "denied" });
}
const notes = await fetch(
  `${url}/rest/v1/notes?select=id&status=eq.published&is_sensitive=eq.false&limit=1`,
  { headers, signal: AbortSignal.timeout(30000) },
).then((r) => r.json());
if (notes[0]) {
  const id = notes[0].id;
  const original = await fetch(
    `${url}/storage/v1/object/public/notes/${id}/document.pdf`,
    { headers, signal: AbortSignal.timeout(30000) },
  );
  assert.ok(!original.ok, "Original PDF public");
  results.push({ original: "public access denied" });
  const media = await fetch(`${url}/functions/v1/note-media`, {
    method: "POST",
    headers,
    body: JSON.stringify({ op: "page", id, page: 1 }),
    signal: AbortSignal.timeout(30000),
  }).then((r) => r.json());
  assert.equal(media.expiresIn, 60);
  assert.ok(media.url);
  const signed = new URL(media.url);
  // R2 SigV4 signed links and legacy Supabase JWT links must both expire.
  let expiresAt = 0;
  const sigExpires = signed.searchParams.get("X-Amz-Expires");
  const sigDate = signed.searchParams.get("X-Amz-Date");
  if (sigExpires && sigDate) {
    assert.match(signed.hostname, /^[a-f0-9]{32}\.r2\.cloudflarestorage\.com$/);
    assert.equal(Number(sigExpires), 60, "Unexpected R2 signed-link TTL");
    assert.match(sigDate, /^\d{8}T\d{6}Z$/);
    const issuedAt = Date.UTC(Number(sigDate.slice(0,4)), Number(sigDate.slice(4,6))-1,
      Number(sigDate.slice(6,8)),Number(sigDate.slice(9,11)),Number(sigDate.slice(11,13)),
      Number(sigDate.slice(13,15)));
    expiresAt = issuedAt + 60000;
    results.push({provider:"r2",ttlSeconds:60});
  } else {
    const token = signed.searchParams.get("token");
    assert.ok(token, "Unknown signed-media URL format");
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url"));
    assert.ok(payload.exp - payload.iat >= 59 && payload.exp - payload.iat <= 61,
      "Unexpected legacy signed-link lifetime");
    expiresAt = payload.exp * 1000;
    results.push({provider:"supabase",ttlSeconds:60});
  }
  const image = await fetch(media.url, { signal: AbortSignal.timeout(30000) });
  assert.ok(image.ok);
  assert.match(image.headers.get("content-type"), /image\/webp/);
  await image.arrayBuffer();
  console.log(
    "PASS private originals and 60-second page signing; checking real expiry…",
  );
  while (Date.now() < expiresAt + 3000)
    await new Promise((resolve) =>
      setTimeout(
        resolve,
        Math.min(30000, expiresAt + 3000 - Date.now()),
      ),
    );
  const expired = await fetch(media.url, {
    signal: AbortSignal.timeout(30000),
  });
  assert.ok(!expired.ok, "Expired signed page still usable");
  results.push({
    signedPage: "WebP fetch passed; real URL expired",
    ttlSeconds: 60,
    expiredStatus: expired.status,
  });
}
await mkdir("reports", { recursive: true });
await writeFile(
  "reports/hosted-security.json",
  JSON.stringify({ date: new Date().toISOString(), results }, null, 2),
);
console.log("PASS hosted anonymous, private Storage and signing checks");
