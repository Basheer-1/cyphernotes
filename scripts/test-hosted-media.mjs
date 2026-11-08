import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
// Uses only public development settings; no sign-in or privileged credentials.
const env = await readFile(".env.example", "utf8");
const value = (name) =>
  env
    .split("\n")
    .find((line) => line.startsWith(name + "="))
    ?.slice(name.length + 1);
const url = value("NEXT_PUBLIC_SUPABASE_URL"),
  key = value("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
const id = process.env.TEST_DRAFT_ID;
if (!id)
  throw new Error(
    "Set TEST_DRAFT_ID to a private draft UUID. This test never changes data.",
  );
for (const op of ["manifest", "page", "publish", "finalize", "reset"]) {
  const response = await fetch(url + "/functions/v1/note-media", {
    method: "POST",
    headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({ op, id, page: 1 }),
    signal: AbortSignal.timeout(20000),
  });
  assert.ok(
    [403, 404].includes(response.status),
    `Anonymous ${op} was not denied (${response.status})`,
  );
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  console.log(`PASS anonymous draft ${op} denied`);
}
const pdf = await fetch(
  `${url}/storage/v1/object/public/notes/${id}/document.pdf`,
  { headers: { apikey: key }, signal: AbortSignal.timeout(20000) },
);
assert.ok(pdf.status >= 400, "Original PDF publicly readable");
console.log("PASS original PDF public URL denied");
for (const table of ["note_files", "note_renders", "note_pages"]) {
  const response = await fetch(`${url}/rest/v1/${table}?select=*`, {
    headers: { apikey: key },
    signal: AbortSignal.timeout(20000),
  });
  assert.ok(response.status >= 400, `${table} publicly readable`);
  console.log(`PASS anonymous ${table} denied`);
}
