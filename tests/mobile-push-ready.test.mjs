import assert from "node:assert/strict";
import test from "node:test";
import { mobilePushReady } from "../src/lib/mobile-auth/push-ready.ts";

const env = {
  MOBILE_AUTH_ENABLED: "true",
  MOBILE_AUTH_GRANTS_VERIFIED: "true",
  STUDENT_OTP_ENABLED: "true",
  STUDENT_BROKER_KEY: "b".repeat(40),
  TURNSTILE_SECRET_KEY: "c".repeat(30),
  MOBILE_TURNSTILE_SITE_KEY: "0x4AAAA-TEST-SITE-KEY",
  MOBILE_AUTH_TURNSTILE_HOSTNAME: "staging.example.org",
  MOBILE_PUSH_ENABLED: "true",
  MOBILE_PUSH_DEVICE_GRANTS_VERIFIED: "true",
};

test("Android push defaults off even when mobile authentication is ready", () => {
  assert.equal(mobilePushReady({}), false);
  assert.equal(mobilePushReady({ ...env, MOBILE_PUSH_ENABLED: undefined }), false);
  assert.equal(mobilePushReady({ ...env, MOBILE_PUSH_DEVICE_GRANTS_VERIFIED: undefined }), false);
  assert.equal(mobilePushReady(env), true);
});

test("each missing prerequisite independently disables device registration", () => {
  for (const key of Object.keys(env)) {
    const candidate = { ...env, [key]: undefined };
    assert.equal(mobilePushReady(candidate), false, key);
  }
});

test("no truthy or unverified device grant aliases enable push", () => {
  assert.equal(mobilePushReady({ ...env, MOBILE_PUSH_ENABLED: "1" }), false);
  assert.equal(mobilePushReady({ ...env, MOBILE_PUSH_DEVICE_GRANTS_VERIFIED: "yes" }), false);
  assert.equal(mobilePushReady({ ...env, MOBILE_AUTH_GRANTS_VERIFIED: "false" }), false);
});
