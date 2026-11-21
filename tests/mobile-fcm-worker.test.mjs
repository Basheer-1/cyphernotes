import assert from "node:assert/strict";
import test from "node:test";
import { GET, POST } from "../src/app/api/mobile/v1/internal/push-dispatch/route.ts";

test("FCM worker remains disabled by default and never reads queue", async () => {
  const original = process.env.MOBILE_PUSH_DELIVERY_ENABLED;
  delete process.env.MOBILE_PUSH_DELIVERY_ENABLED;
  try {
    const response = await POST(new Request("https://example.test/api/mobile/v1/internal/push-dispatch", {
      method: "POST",
    }));
    assert.equal(response.status, 503);
    const result = await response.json();
    assert.equal(result.ok, false);
  } finally {
    if (original === undefined) delete process.env.MOBILE_PUSH_DELIVERY_ENABLED;
    else process.env.MOBILE_PUSH_DELIVERY_ENABLED = original;
  }
});

test("FCM worker rejects missing or incorrect dispatch credentials before DB access", async () => {
  const before = {
    enabled: process.env.MOBILE_PUSH_DELIVERY_ENABLED,
    secret: process.env.MOBILE_PUSH_DISPATCH_TOKEN,
  };
  process.env.MOBILE_PUSH_DELIVERY_ENABLED = "true";
  process.env.MOBILE_PUSH_DISPATCH_TOKEN = "a".repeat(64);
  try {
    const endpoint = "https://example.test/api/mobile/v1/internal/push-dispatch";
    const missing = await POST(new Request(endpoint, { method: "POST" }));
    assert.equal(missing.status, 401);
    const wrong = await POST(new Request(endpoint, {
      method: "POST",
      headers: { Authorization: "Bearer " + "b".repeat(64) },
    }));
    assert.equal(wrong.status, 401);
  } finally {
    if (before.enabled === undefined) delete process.env.MOBILE_PUSH_DELIVERY_ENABLED;
    else process.env.MOBILE_PUSH_DELIVERY_ENABLED = before.enabled;
    if (before.secret === undefined) delete process.env.MOBILE_PUSH_DISPATCH_TOKEN;
    else process.env.MOBILE_PUSH_DISPATCH_TOKEN = before.secret;
  }
});

test("GET cannot start dispatch", async () => {
  const response = await GET();
  assert.equal(response.status, 405);
});
