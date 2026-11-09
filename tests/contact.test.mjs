import test from "node:test";
import assert from "node:assert/strict";
import { readContact } from "../src/lib/contact/validation.ts";
import { sendContact } from "../src/app/(site)/contact/actions.ts";
function form(overrides = {}) {
  const f = new FormData();
  for (const [k, v] of Object.entries({
    name: "Visitor",
    email: "visitor@example.test",
    topic: "question",
    message: "A useful contact message.",
    ...overrides,
  }))
    f.set(k, v);
  return f;
}
test("contact input normalizes names/email but keeps message text as text", () => {
  assert.deepEqual(
    readContact(
      form({
        name: " Visitor ",
        email: " VISITOR@EXAMPLE.TEST ",
        message: "<script>alert(1)</script>",
      }),
    ),
    {
      name: "Visitor",
      email: "visitor@example.test",
      topic: "question",
      message: "<script>alert(1)</script>",
    },
  );
});
test("contact validation rejects forged, oversized and controlled fields", () => {
  for (const input of [
    { name: "" },
    { name: "x".repeat(81) },
    { name: "bad\nname" },
    { email: "invalid" },
    { email: "bad\u0007@example.test" },
    { email: "a".repeat(250) + "@example.test" },
    { topic: "__proto__" },
    { topic: "admin" },
    { message: "short" },
    { message: "x".repeat(4001) },
    { message: "bad\u0000 message" },
  ])
    assert.equal(readContact(form(input)), null, JSON.stringify(input));
});
test("honeypot has no database side effects; stale/fast forms fail before submission", async () => {
  assert.deepEqual(
    await sendContact({}, form({ website: "https://bot.test" })),
    { success: true },
  );
  for (const started_at of [
    String(Date.now()),
    String(Date.now() + 60000),
    "not-a-date",
    "1",
  ])
    assert.ok((await sendContact({}, form({ started_at }))).error);
});
