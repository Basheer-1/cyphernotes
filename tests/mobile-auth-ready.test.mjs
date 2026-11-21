import assert from "node:assert/strict";
import test from "node:test";
import { mobileAuthReady } from "../src/lib/mobile-auth/ready.ts";

const complete = {
  MOBILE_AUTH_ENABLED: "true",
  MOBILE_AUTH_GRANTS_VERIFIED: "true",
  STUDENT_OTP_ENABLED: "true",
  STUDENT_BROKER_KEY: "b".repeat(40),
  TURNSTILE_SECRET_KEY: "c".repeat(30),
  MOBILE_TURNSTILE_SITE_KEY: "0x4AAAA-TEST-SITE-KEY",
  MOBILE_AUTH_TURNSTILE_HOSTNAME: "staging.example.org",
};

test("mobile authentication is disabled without explicit complete setup", () => {
  assert.equal(mobileAuthReady({}), false);
  assert.equal(mobileAuthReady({ ...complete, MOBILE_AUTH_ENABLED: "false" }), false);
  assert.equal(mobileAuthReady({ ...complete, MOBILE_AUTH_GRANTS_VERIFIED: "false" }), false);
  assert.equal(mobileAuthReady(complete), true);
});

test("missing verification or broker configuration always fails closed", () => {
  for (const key of Object.keys(complete)) {
    const variant = { ...complete };
    delete variant[key];
    assert.equal(mobileAuthReady(variant), false, key);
  }
});

test("malformed or weak configuration cannot enable privileged endpoints", () => {
  assert.equal(mobileAuthReady({ ...complete, STUDENT_BROKER_KEY: "short" }), false);
  assert.equal(mobileAuthReady({ ...complete, TURNSTILE_SECRET_KEY: "short" }), false);
  assert.equal(mobileAuthReady({ ...complete, STUDENT_OTP_ENABLED: "false" }), false);
  assert.equal(mobileAuthReady({ ...complete, MOBILE_AUTH_TURNSTILE_HOSTNAME: "" }), false);
});


test("production hostname requires its own mobile-only Turnstile secret", () => {
  const prod = { ...complete, MOBILE_AUTH_TURNSTILE_HOSTNAME: "smiunotes.com" };
  assert.equal(mobileAuthReady(prod), false);
  assert.equal(mobileAuthReady({ ...prod, MOBILE_TURNSTILE_SECRET_KEY: "m".repeat(30) }), true);
  assert.equal(mobileAuthReady({ ...prod, MOBILE_TURNSTILE_SECRET_KEY: "short" }), false);
});
