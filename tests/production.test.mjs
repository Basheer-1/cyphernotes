import test from "node:test";
import assert from "node:assert/strict";
import { verifyTurnstile } from "../supabase/functions/contact-intake/policy.ts";
import { readBody } from "../supabase/functions/_shared/body.ts";
const secret = "fixture-private-verifier",
  hosts = ["notes.example.test"];
function upstream(data, status = 200) {
  return async () =>
    new Response(JSON.stringify(data), {
      status,
      headers: { "Content-Type": "application/json" },
    });
}
test("Turnstile requires successful single-use provider result, expected host and action", async () => {
  assert.equal(
    await verifyTurnstile(
      "token",
      secret,
      hosts,
      upstream({ success: true, hostname: hosts[0], action: "contact" }),
    ),
    true,
  );
  for (const data of [
    { success: false },
    { success: true, hostname: "evil.test", action: "contact" },
    { success: true, hostname: hosts[0], action: "login" },
    { success: true, hostname: hosts[0] },
  ])
    assert.equal(
      await verifyTurnstile("token", secret, hosts, upstream(data)),
      false,
    );
  assert.equal(
    await verifyTurnstile("token", secret, hosts, async () => {
      throw Error("offline");
    }),
    false,
  );
  assert.equal(await verifyTurnstile("", secret, hosts), false);
  assert.equal(await verifyTurnstile("x".repeat(2049), secret, hosts), false);
  assert.equal(
    await verifyTurnstile(
      "token",
      "1x0000000000000000000000000000000AA",
      hosts,
      upstream({ success: true, hostname: hosts[0], action: "contact" }),
    ),
    false,
  );
});
test("streamed body cap rejects missing/forged length headers and Unicode byte overflow", async () => {
  assert.equal(
    await readBody(
      new Request("https://example.test", { method: "POST", body: "abc" }),
      3,
    ),
    "abc",
  );
  await assert.rejects(
    readBody(
      new Request("https://example.test", { method: "POST", body: "éé" }),
      3,
    ),
    /body_limit/,
  );
  await assert.rejects(
    readBody(
      new Request("https://example.test", {
        method: "POST",
        body: "abcd",
        headers: { "content-length": "1" },
      }),
      3,
    ),
    /body_limit/,
  );
});

test("verifier keeps provider codes on HTTP errors without logging credentials", async () => {
  const diagnostics = [];
  assert.equal(await verifyTurnstile("private-token", secret, hosts,
    upstream({success:false, "error-codes":["invalid-input-secret", "untrusted-extra"]},400),
    value => diagnostics.push(value)), false);
  assert.deepEqual(diagnostics, [{reason:"provider_rejected",httpStatus:400,errorCodes:["invalid-input-secret"]}]);
  assert.ok(!JSON.stringify(diagnostics).includes(secret));
  assert.ok(!JSON.stringify(diagnostics).includes("private-token"));
  for (const code of ["timeout-or-duplicate", "invalid-input-response"]) {
    assert.equal(await verifyTurnstile("token", secret, hosts,
      upstream({success:false,"error-codes":[code]})), false);
  }
});
