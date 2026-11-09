import test from "node:test";
import assert from "node:assert/strict";
import {
  TTL,
  canRead,
  webpDimensions,
} from "../supabase/functions/note-media/policy.ts";
test("viewer allows published notes but keeps drafts owner/admin only", () => {
  const draft = { status: "draft", contributor_id: "owner" };
  assert.equal(canRead(draft, null), false);
  assert.equal(canRead(draft, { id: "peer", role: "contributor" }), false);
  assert.equal(canRead(draft, { id: "owner", role: "contributor" }), true);
  assert.equal(canRead(draft, { id: "admin", role: "admin" }), true);
  assert.equal(canRead({ ...draft, status: "published" }, null), false);
  assert.equal(
    canRead(
      { ...draft, status: "published" },
      { id: "student", role: "student" },
    ),
    true,
  );
  assert.equal(canRead(draft, { id: "owner", role: "student" }), false);
  assert.equal(TTL, 60);
});
test("WebP verification rejects nonimages and huge dimensions", () => {
  const b = new Uint8Array(40);
  const put = (s, n) => b.set(new TextEncoder().encode(s), n);
  put("RIFF", 0);
  put("WEBP", 8);
  put("VP8X", 12);
  b[24] = 99;
  b[27] = 199;
  assert.deepEqual(webpDimensions(b), { width: 100, height: 200 });
  b[25] = 255;
  assert.equal(webpDimensions(b), null);
  assert.equal(
    webpDimensions(new TextEncoder().encode("<html>not an image</html>")),
    null,
  );
});
