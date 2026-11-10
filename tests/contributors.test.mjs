import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { applicationInput } from "../src/lib/contributors/validation.ts";
import { normalizeAvatar } from "../src/lib/contributors/image.ts";
import { createAvatarHandler } from "../supabase/functions/avatar-media/handler.ts";
const secret = "synthetic-broker-secret-not-real-123456789";
function form(phone, reason = "") {
  const f = new FormData();
  f.set("phone", phone);
  f.set("reason", reason);
  f.set("student_name", "Forged");
  return f;
}
test("application input accepts local 11-digit phones, ignores identity fields and rejects invalid data", () => {
  assert.deepEqual(applicationInput(form("03001234567", "My notes")), {
    phone: "+923001234567",
    reason: "My notes",
  });
  for (const phone of [
    "+923001234567",
    "+92 (300) 123-4567",
    "0300123456",
    "030012345678",
    "02001234567",
    "03001234abc",
    "+92javascript:alert(1)",
  ])
    assert.equal(applicationInput(form(phone)), null);
  assert.equal(applicationInput(form("03001234567", "x".repeat(1001))), null);
});
test("image decoder rejects spoofed, oversized and animated images; strips metadata and resizes", async () => {
  const jpg = await sharp({
    create: { width: 600, height: 400, channels: 3, background: "#7871de" },
  })
    .withExif({ IFD0: { Artist: "private-fixture" } })
    .jpeg()
    .toBuffer();
  const result = await normalizeAvatar(jpg, "image/jpeg"),
    meta = await sharp(result).metadata();
  assert.equal(meta.format, "webp");
  assert.equal(meta.width, 256);
  assert.equal(meta.height, 256);
  assert.equal(meta.exif, undefined);
  assert.ok(result.length < 150000);
  for (const [bytes, mime] of [
    [Buffer.from("<svg></svg>"), "image/png"],
    [jpg, "image/svg+xml"],
    [Buffer.alloc(2 * 1024 * 1024 + 1), "image/png"],
  ])
    await assert.rejects(() => normalizeAvatar(bytes, mime));
  const pixels = Buffer.from([
    ...Array(4).fill([255, 0, 0]).flat(),
    ...Array(4).fill([0, 0, 255]).flat(),
  ]);
  const animatedWebp = await sharp(pixels, {
    raw: { width: 2, height: 4, channels: 3, pageHeight: 2 },
  })
    .webp({ loop: 0, delay: [100, 100] })
    .toBuffer();
  assert.equal((await sharp(animatedWebp).metadata()).pages, 2);
  await assert.rejects(() => normalizeAvatar(animatedWebp, "image/webp"));
  const huge = await sharp({
    create: { width: 8001, height: 1, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  await assert.rejects(() => normalizeAvatar(huge, "image/png"));
});
function harness({
  authenticated = true,
  allowed = true,
  commit = true,
  previous = null,
} = {}) {
  const events = [];
  let checks = 0;
  const scoped = {
    auth: {
      getUser: async () => ({
        data: { user: authenticated ? { id: "own-user" } : null },
      }),
    },
    rpc: async () => {
      checks++;
      return allowed
        ? { data: { profile_id: "own-profile" } }
        : { error: { message: "denied" } };
    },
  };
  const service = {
    rpc: async (name, args) => {
      events.push([name, args]);
      return name === "avatar_change_state"
        ? { data: { path: previous } }
        : { data: commit };
    },
    storage: {
      from: () => ({
        upload: async (path) => {
          events.push(["upload", path]);
          return {};
        },
        remove: async (paths) => {
          events.push(["remove", paths]);
          return {};
        },
      }),
    },
  };
  return {
    handler: createAvatarHandler({
      brokerKey: secret,
      scoped: () => scoped,
      service,
    }),
    events,
    checks: () => checks,
  };
}
const request = (body, key = secret) =>
  new Request("https://fixture.test", {
    method: "POST",
    headers: { "x-student-broker-key": key, Authorization: "Bearer fixture" },
    body: JSON.stringify(body),
  });
test("photo broker rejects missing server trust, invalid sessions and revoked access before storage", async () => {
  for (const [options, key, status] of [
    [{}, "wrong", 401],
    [{ authenticated: false }, secret, 401],
    [{ allowed: false }, secret, 403],
  ]) {
    const h = harness(options);
    assert.equal(
      (await h.handler(request({ op: "remove" }, key))).status,
      status,
    );
    assert.deepEqual(h.events, []);
  }
});
test("photo broker rejects arbitrary image bytes even with trusted server credentials", async () => {
  const h = harness();
  assert.equal(
    (
      await h.handler(
        request({
          op: "upload",
          image: Buffer.from("<script>bad</script>").toString("base64"),
        }),
      )
    ).status,
    400,
  );
  assert.deepEqual(h.events, []);
});
test("concurrent photo replacement rolls back loser and never deletes current picture", async () => {
  const image = await sharp({
    create: { width: 20, height: 20, channels: 3, background: "red" },
  })
    .webp()
    .toBuffer();
  for (const commit of [true, false]) {
    const h = harness({ commit, previous: "own-user/old.webp" });
    const response = await h.handler(
      request({ op: "upload", image: image.toString("base64") }),
    );
    assert.equal(response.status, commit ? 200 : 409);
    const upload = h.events.find((e) => e[0] === "upload")[1];
    assert.match(upload, /^own-user\/[0-9a-f-]+\.webp$/);
    assert.deepEqual(
      h.events.find((e) => e[0] === "remove")[1],
      commit ? ["own-user/old.webp"] : [upload],
    );
    assert.equal(h.checks(), 2);
  }
});
test("removal clears pointer before deleting prior object", async () => {
  const h = harness({ previous: "own-user/old.webp" });
  assert.equal((await h.handler(request({ op: "remove" }))).status, 200);
  assert.deepEqual(
    h.events.map((e) => e[0]),
    ["avatar_change_state", "commit_avatar", "remove"],
  );
  assert.equal(h.events[1][1].p_path, null);
  assert.equal(h.events[1][1].p_user, "own-user");
});

test("offline backup integrity detects corruption and local restore refuses production URLs", async () => {
  const { mkdtemp, mkdir, writeFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { createHash } = await import("node:crypto");
  const { spawnSync } = await import("node:child_process");
  const { verifyBackup } = await import("../scripts/backup-storage.mjs");
  const dir = await mkdtemp(join(tmpdir(), "vip-backup-"));
  try {
    await mkdir(join(dir, "objects"));
    const bytes = Buffer.from("synthetic-pdf-bytes"),
      hash = createHash("sha256").update(bytes).digest("hex"),
      file = "a".repeat(64) + ".bin";
    await writeFile(join(dir, "objects", file), bytes);
    await writeFile(
      join(dir, "manifest.json"),
      JSON.stringify({
        version: 1,
        buckets: [{ id: "notes", public: false }],
        objects: [{ file, bytes: bytes.length, sha256: hash }],
      }),
    );
    assert.equal((await verifyBackup(dir)).objects.length, 1);
    await writeFile(join(dir, "objects", file), "corrupt");
    await assert.rejects(() => verifyBackup(dir), /integrity/);
    const result = spawnSync(
      process.execPath,
      ["scripts/restore-storage-local.mjs", dir],
      {
        env: {
          ...process.env,
          CN_LOCAL_URL: "https://production-fixture.supabase.co",
          CN_LOCAL_SERVICE_KEY: "unused-synthetic-key",
        },
        encoding: "utf8",
      },
    );
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /restricted to the local/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
