import test from "node:test";
import assert from "node:assert/strict";
import { resolveStaff } from "../src/lib/auth/resolve-staff.ts";
import { readLoginInput } from "../src/lib/auth/policy.ts";

function client({
  user = null,
  authError = null,
  member = null,
  memberError = null,
} = {}) {
  let queried = false;
  return {
    auth: { getUser: async () => ({ data: { user }, error: authError }) },
    from(table) {
      queried = true;
      assert.equal(table, "staff_members");
      return {
        select(column) {
          assert.equal(column, "role");
          return {
            eq(column, id) {
              assert.equal(column, "user_id");
              assert.equal(id, user.id);
              return {
                maybeSingle: async () => ({ data: member, error: memberError }),
              };
            },
          };
        },
      };
    },
    queried: () => queried,
  };
}

test("anonymous and invalid users never query membership", async () => {
  for (const authError of [null, { message: "invalid token" }]) {
    const supabase = client({ authError });
    assert.equal(await resolveStaff(supabase), null);
    assert.equal(supabase.queried(), false);
  }
});
test("user-editable admin metadata cannot grant staff access", async () => {
  const supabase = client({
    user: { id: "user-a", user_metadata: { role: "admin" } },
  });
  assert.equal(await resolveStaff(supabase), null);
});
test("missing, revoked, unknown or unreadable membership fails closed", async () => {
  for (const membership of [
    { member: null },
    { member: { role: "owner" } },
    { member: { role: "admin" }, memberError: { message: "unavailable" } },
  ]) {
    assert.equal(
      await resolveStaff(client({ user: { id: "user-a" }, ...membership })),
      null,
    );
  }
});
test("verified staff receives only the current database role", async () => {
  for (const role of ["admin", "contributor"]) {
    const result = await resolveStaff(
      client({
        user: { id: "user-a", user_metadata: { role: "admin" } },
        member: { role },
      }),
    );
    assert.equal(result.role, role);
    assert.equal(result.user.id, "user-a");
  }
});
test("credentials reject malformed, missing and oversized values", () => {
  for (const [email, password] of [
    ["invalid", "test"],
    ["test@example.com", ""],
    ["x".repeat(255) + "@example.com", "test"],
    ["test@example.com", "x".repeat(1025)],
  ]) {
    const form = new FormData();
    form.set("email", email);
    form.set("password", password);
    assert.equal(readLoginInput(form), null);
  }
  assert.equal(readLoginInput(new FormData()), null);
});
test("email is trimmed, password whitespace is preserved", () => {
  const form = new FormData();
  form.set("email", " staff@example.com ");
  form.set("password", " secret ");
  assert.deepEqual(readLoginInput(form), {
    email: "staff@example.com",
    password: " secret ",
  });
});

test("public configuration rejects accidental privileged keys", async () => {
  const { getSupabaseConfig } = await import("../src/lib/supabase/config.ts");
  const oldUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const oldKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  try {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    assert.equal(getSupabaseConfig(), null);
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "invalid-key-fixture";
    assert.throws(getSupabaseConfig, /publishable key/);
  } finally {
    if (oldUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = oldUrl;
    if (oldKey === undefined)
      delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = oldKey;
  }
});

test("real Supabase SSR session validation reads the clock inside __loadSession", async () => {
  const { createServerClient } = await import("@supabase/ssr");
  const session = {
    access_token: "fixture-token",
    refresh_token: "fixture-refresh",
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    expires_in: 3600,
    token_type: "bearer",
    user: { id: "fixture-user", aud: "authenticated" },
  };
  const originalNow = Date.now;
  const stacks = [];
  try {
    Date.now = () => {
      stacks.push(new Error().stack ?? "");
      return originalNow();
    };
    const db = createServerClient(
      "https://example.supabase.co",
      "sb_publishable_fixture",
      {
        cookies: {
          getAll: () => [
            {
              name: "sb-example-auth-token",
              value:
                "base64-" +
                Buffer.from(JSON.stringify(session)).toString("base64url"),
            },
          ],
          setAll: () => {},
        },
        global: {
          fetch: async () =>
            new Response(JSON.stringify(session.user), {
              headers: { "Content-Type": "application/json" },
            }),
        },
      },
    );
    const { data, error } = await db.auth.getUser();
    assert.equal(error, null);
    assert.equal(data.user.id, session.user.id);
  } finally {
    Date.now = originalNow;
  }
  assert.ok(
    stacks.some((stack) => stack.includes("__loadSession")),
    "SDK expiry clock path changed; review request-time boundary regression",
  );
});
