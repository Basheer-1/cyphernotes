import { test } from "node:test";
import assert from "node:assert/strict";
import { validMobileSession } from "../src/lib/mobile-auth/session-shape.ts";
const access = "x".repeat(40);
test("accepts actual 12-character Supabase refresh-token format", () => {
  assert.equal(validMobileSession({access_token: access, refresh_token: "123456789012"}), true);
});
test("rejects missing and malformed session values", () => {
  for (const value of [null, {}, {access_token: access, refresh_token: "short"}, {access_token: "short", refresh_token: "123456789012"}, {access_token: access, refresh_token: null}]) {
    assert.equal(validMobileSession(value), false);
  }
});
