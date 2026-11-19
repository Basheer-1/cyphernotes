import { test } from "node:test";
import assert from "node:assert/strict";
import { createStudentHandler } from "../supabase/functions/student-auth/handler.ts";
import {
  studentId,
  otpCode,
  keyedLookup,
  GENERIC,
  candidateEmail,
} from "../supabase/functions/student-auth/policy.ts";
import { resolveReader } from "../src/lib/students/resolve-reader.ts";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
const key = "test-only-broker-key-with-at-least-32-characters";
const uuid = "a1000000-0000-4000-8000-000000000001";
const challenge = "b1000000-0000-4000-8000-000000000001";
function harness({
  eligible = true,
  enabled = true,
  valid = true,
  complete = true,
  provision=false,
  passwordEligible=true,
  passwordValid=true,
} = {}) {
  const sent = [],
    jobs = [],
    calls = [];
  let spent = false,created=!provision;
  const session = {
    access_token:
      "x." +
      Buffer.from(JSON.stringify({ session_id: challenge })).toString(
        "base64url",
      ) +
      ".x",
    refresh_token: "fixture-only-refresh",
  };
  const db = {
    rpc: async (name, args) => {
      calls.push({ name, args });
      if (name === "begin_student_claim") return { data: { challenge } };
      if (name === "begin_student_password_login") return { data: passwordEligible ? { email: "registered@example.com", user_id: uuid } : null };
      if (name === "student_claim_delivery")
        return {
          data: eligible
            ? { email: "registered@example.com", existing_user: created?uuid:null }
            : null,
        };
      if (name === "attempt_student_challenge")
        return { data: eligible && !spent ? "registered@example.com" : null };
      if (name === "complete_student_challenge") {
        spent = true;
        return { data: complete };
      }
      throw Error("Unexpected RPC");
    },
    auth: {
      admin:{createUser:async(input)=>{calls.push({name:"createUser",args:input});created=true;return {data:{user:{id:uuid}}};}},
      signInWithPassword: async (input) => passwordValid && input.password === "known-secret-123"
        ? { data: { session, user: { id: uuid } } }
        : { error: { message: "Provider private detail" }, data: { session: null, user: null } },
      signInWithOtp: async (input) => {
        sent.push(input);
        return { data: {} };
      },
      verifyOtp: async (input) =>
        input.token === "123456" && valid
          ? { data: { session, user: { id: uuid } } }
          : {
              data: { session: null },
              error: { message: "Provider private detail" },
            },
      getUser: async () => ({
        data: { user: { id: uuid, email: "registered@example.com" } },
      }),
    },
  };
  const handler = createStudentHandler({
    brokerKey: key,
    enabled,
    client: () => db,
    waitUntil: (p) => jobs.push(p),
  });
  async function request(body, brokerKey = key) {
    return handler(
      new Request("https://fixture.invalid/student-auth", {
        method: "POST",
        headers: {
          "x-student-broker-key": brokerKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      }),
    );
  }
  return { request, sent, jobs, calls };
}
test("IDs remain strings with leading zeros; email and OTP are never accepted as an ID", async () => {
  assert.equal(studentId(" 000123 "), "000123");
  assert.equal(studentId("ab-12"), "AB-12");
  for (const bad of [123, "", "email@example.com", "../admin", "x".repeat(33)])
    assert.equal(studentId(bad), null);
  for (const bad of ["12345", "abcdef", 123456, "1234567"])
    assert.equal(otpCode(bad), null);
  assert.equal((await keyedLookup("000123", key)).length, 64);
  assert.notEqual(
    await keyedLookup("000123", key),
    await keyedLookup("000123", key + "different"),
  );
});
test("send uses registered directory email only and generic unknown-ID response", async () => {
  for (const eligible of [true, false]) {
    const h = harness({ eligible });
    const r = await h.request({
      op: "send",
      studentId: "000123",
      email: "attacker@example.com",
    });
    const data = await r.json();
    assert.equal(r.status, 200);
    assert.deepEqual(data, { challenge, message: GENERIC });
    await Promise.all(h.jobs);
    assert.equal(h.sent.length, eligible ? 1 : 0);
    if (eligible)
      assert.deepEqual(h.sent[0], {
        email: "registered@example.com",
        options: { shouldCreateUser: false },
      });
    assert.ok(!JSON.stringify(data).includes("@"));
  }
});
test("OTP provider success grants the matching identity; replay and incorrect code fail generically", async () => {
  const h = harness();
  const wrong = await h.request({ op: "verify", challenge, code: "000000" });
  assert.equal(wrong.status, 400);
  const right = await h.request({ op: "verify", challenge, code: "123456" });
  assert.equal(right.status, 200);
  assert.ok((await right.json()).session);
  const replay = await h.request({ op: "verify", challenge, code: "123456" });
  assert.equal(replay.status, 400);
  assert.ok(
    !JSON.stringify(await wrong.json()).includes("Provider private detail"),
  );
  assert.equal(
    h.calls.filter((x) => x.name === "complete_student_challenge").length,
    1,
  );
});
test("expired provider code, wrong Student ID challenge and denied grant cannot establish a session", async () => {
  for (const options of [
    { valid: false },
    { eligible: false },
    { complete: false },
  ]) {
    const h = harness(options),
      r = await h.request({ op: "verify", challenge, code: "123456" });
    assert.equal(r.status, 400);
    assert.ok(!(await r.json()).session);
  }
});
test("missing operator approval and untrusted Edge callers cannot send", async () => {
  const h = harness({ enabled: false });
  assert.equal(
    (await h.request({ op: "send", studentId: "000123" })).status,
    503,
  );
  assert.equal(h.sent.length, 0);
  assert.equal(
    (await harness().request({ op: "send", studentId: "000123" }, "wrong"))
      .status,
    401,
  );
});
test("reader trusts current membership or scoped directory RPC, never editable metadata", async () => {
  for (const role of [null, "admin", "contributor"]) {
    const db = {
      auth: {
      admin:{createUser:async(input)=>{calls.push({name:"createUser",args:input});created=true;return {data:{user:{id:uuid}}};}},
        getUser: async () => ({
          data: {
            user: {
              id: uuid,
              user_metadata: { role: "admin", name: "Forged" },
            },
          },
        }),
      },
      from: () => ({
        select() {
          return this;
        },
        eq() {
          return this;
        },
        maybeSingle: async () => ({ data: role ? { role } : null }),
      }),
      rpc: async () => ({ data: "Directory Student" }),
    };
    const reader = await resolveReader(db);
    assert.equal(reader.role, role ?? "student");
    assert.equal(reader.name, role ? null : "Directory Student");
    if (!role) {
      db.rpc = async () => ({ data: null });
      assert.equal(await resolveReader(db), null);
    }
  }
});
test("CSV validates locally, preserves zeros and rejects duplicate IDs/emails without printing records", () => {
  const dir = mkdtempSync(tmpdir() + "/cn-students-"),
    file = dir + "/fixture.csv";
  try {
    for (const [contents, valid] of [
      ["student_id,field_code,student_name\n00001,CS,Example Student\n", true],
      ["student_id,student_name\n00001,Example Student\n", true],
      [
        "student_id,student_name\n00001,Example Student\n00001,Other Student\n",
        false,
      ],
      [
        "student_id,student_name,registered_email\n00001,Example Student,same@example.com\n00002,Other Student,same@example.com\n",
        false,
      ],
      ["student_id,student_name\n00001,\n", false],
      ["student_id,student_name\n00001,12345\n", false],
    ]) {
      writeFileSync(file, contents);
      const r = spawnSync("python3", ["scripts/import-students.py", file], {
        encoding: "utf8",
      });
      assert.equal(r.status === 0, valid);
      assert.ok(!(r.stdout + r.stderr).includes("student@example.com"));
      assert.ok(!(r.stdout + r.stderr).includes("Example Student"));
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("candidate email normalizes personal addresses; registration send never completes a claim", async () => {
  assert.equal(candidateEmail(" Student@Gmail.com "), "student@gmail.com");
  assert.equal(candidateEmail("bad\naddress@example.com"), null);
  const h = harness();
  await h.request({ op: "send", studentId: "00001", email: "new@example.com" });
  await Promise.all(h.jobs);
  assert.equal(
    h.calls.find((x) => x.name === "begin_student_claim").args.p_email,
    "new@example.com",
  );
  assert.equal(
    h.calls.filter((x) => x.name === "complete_student_challenge").length,
    0,
  );
});

test("first registration provisions only a pending Auth account, not a directory claim",async()=>{
 const h=harness({provision:true});const r=await h.request({op:"send",studentId:"00001",email:"registered@example.com"});await Promise.all(h.jobs);
 assert.equal(r.status,200);assert.equal(h.calls.filter(c=>c.name==="createUser").length,1);assert.equal(h.sent.length,1);
 assert.equal(h.calls.filter(c=>c.name==="complete_student_challenge").length,0);
});

test("password login returns session only for eligible, correctly authenticated Student IDs", async () => {
  const h = harness();
  const response = await h.request({ op: "password", studentId: "CSC-26F-027", password: "known-secret-123" });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.ok(result.session?.access_token);
  assert.ok(!JSON.stringify(result).includes("registered@example.com"));
  assert.equal(h.calls.filter(x => x.name === "begin_student_password_login").length, 1);
  assert.equal(h.calls.find(x => x.name === "begin_student_password_login").args.p_student_id, "CSC-26F-027");
});

test("password login denies unknown IDs, bad passwords and unauthenticated broker callers", async () => {
  for (const options of [{ passwordEligible: false }, { passwordValid: false }]) {
    const h = harness(options);
    const r = await h.request({ op: "password", studentId: "CSC-26F-027", password: "wrong-secret" });
    assert.equal(r.status, 401);
    const body = JSON.stringify(await r.json());
    assert.ok(!body.includes("registered@example.com"));
    assert.ok(!body.includes("Provider private detail"));
    assert.ok(!body.includes("access_token"));
  }
  const h = harness();
  const response = await h.request({ op: "password", studentId: "CSC-26F-027", password: "known-secret-123" }, "wrong broker key");
  assert.equal(response.status, 401);
  assert.equal(h.calls.length, 0);
});
