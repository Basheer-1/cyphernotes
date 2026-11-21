import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const script = resolve(root, "scripts/mobile-notification-qa.mjs");
function run(origin) {
  return spawnSync(process.execPath, [script], {
    cwd: root,
    encoding: "utf8",
    timeout: 5000,
    env: {
      PATH: process.env.PATH,
      MOBILE_QA_ORIGIN: origin,
      MOBILE_QA_REQUIRE_AUTH: "true",
    },
  });
}
test("QA harness rejects production domain and production subdomains", () => {
  for (const origin of ["https://smiunotes.com", "https://mobile.smiunotes.com"]) {
    const result = run(origin);
    assert.equal(result.status, 2, origin);
    assert.match(result.stderr, /BLOCKED/);
  }
});
test("QA harness rejects insecure HTTP, embedded credentials, and URL query", () => {
  for (const origin of [
    "http://isolated-preview.example.com",
    "https://user:password@isolated-preview.example.com",
    "https://isolated-preview.example.com/?test=true",
  ]) {
    const result = run(origin);
    assert.equal(result.status, 2, origin);
    assert.match(result.stderr, /BLOCKED/);
  }
});
