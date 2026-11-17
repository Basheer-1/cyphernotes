// Run after `npm run build`. Uses the local production server, never creates accounts.
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3190",
  ],
  {
    env: { ...process.env, CYPHERNOTES_PUBLIC_LAUNCH: "true" },
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let logs = "";
try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Production server did not become ready")),
      15000,
    );
    for (const stream of [server.stdout, server.stderr])
      stream.on("data", (chunk) => {
        logs += chunk;
        if (logs.includes("Ready in")) {
          clearTimeout(timer);
          resolve();
        }
      });
    server.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Server exited: ${code}`));
    });
  });
  for (const cookie of [
    "",
    "sb-qwfofzydcypusgylukdr-auth-token=base64-eyJ1c2VyIjp7InJvbGUiOiJhZG1pbiJ9fQ==",
  ]) {
    for (const path of [
      "/staff",
      "/admin",
      "/admin/catalogue",
      "/admin/messages",
      "/admin/students",
      "/staff/notes/new",
      "/staff/notes/40000000-0000-4000-8000-000000000001/preview",
      "/api/staff/notes/40000000-0000-4000-8000-000000000001/pages/1",
      "/staff/notes/40000000-0000-4000-8000-000000000001",
    ]) {
      const response = await fetch("http://127.0.0.1:3190" + path, {
        redirect: "manual",
        headers: { cookie },
      });
      const html = await response.text();
      assert.equal(response.headers.get("cache-control"), "private, no-store");
      assert.ok(
        response.headers.get("location") === "/login" ||
          html.includes("url=/login") ||
          html.includes("NEXT_REDIRECT;replace;/login;"),
        "Protected route did not redirect to login",
      );
      assert.ok(
        !html.includes("Manage your notes, PDFs and drafts.") &&
          !html.includes(
            "Manage departments, subjects and private note drafts.",
          ),
        "Protected content leaked",
      );
      console.log(
        `PASS ${path}: ${cookie ? "forged cookie" : "anonymous"} denied`,
      );
    }
  }
  // Current SMIUNotes is public-first. Do not reintroduce the old
  // CypherNotes email/password login or student-only browsing assumptions.
  for (const [path, marker] of [
    ["/about", "About SMIU Notes"],
    ["/contact", "Contact"],
    ["/privacy", "Privacy notice"],
    ["/disclaimer", "Disclaimer"],
    ["/verify", "Student ID"],
    ["/recover", "recovery"],
  ]) {
    const res = await fetch("http://127.0.0.1:3190" + path);
    const body = await res.text();
    assert.equal(res.status, 200, `Expected public page: ${path}`);
    assert.ok(body.toLowerCase().includes(marker.toLowerCase()), `Missing public page content: ${path}`);
    assert.ok(!body.includes("service_role") && !body.includes("sb_secret_"), "Secret-looking content in public HTML");
    console.log(`PASS public support ${path}`);
  }
  for (const path of ["/", "/browse", "/browse/semester", "/browse/subject", "/browse/department", "/updates", "/forum", "/contributors"]) {
    const res = await fetch("http://127.0.0.1:3190" + path, { redirect: "manual" });
    const body = await res.text();
    assert.ok(res.status === 200, `Public page ${path} unexpected HTTP ${res.status}`);
    assert.ok(!res.headers.get("location"), `Public route unexpectedly redirected: ${path}`);
    assert.ok(!body.includes("sb_secret_") && !body.includes("SUPABASE_SERVICE_ROLE_KEY"), `Sensitive data in public page ${path}`);
    console.log(`PASS public first browsing ${path}`);
  }
  const login = await fetch("http://127.0.0.1:3190/login", { redirect: "manual" });
  const loginText = await login.text();
  assert.ok([200, 307, 308].includes(login.status), "Login route failed");
  assert.ok(login.status !== 200 || /Student ID|verify|Opening/i.test(loginText),
    "Unexpected legacy login form");
  console.log("PASS old /login resolves to Student ID sign-in");
  const worker = await fetch("http://127.0.0.1:3190/pdfjs/pdf.worker.min.mjs");
  assert.equal(worker.status, 200);
  assert.match(worker.headers.get("content-type") ?? "", /javascript/);
  console.log("PASS pinned PDF worker served locally");
  for (const path of ["/api/notes/not-a-uuid/pages/1", "/api/notes/40000000-0000-4000-8000-000000000001/pages/999"]) {
    const res = await fetch("http://127.0.0.1:3190" + path);
    const body = await res.text();
    assert.ok([400, 401, 403, 404, 405].includes(res.status), `Invalid media request unexpectedly allowed: ${path} (${res.status})`);
    assert.ok(!body.includes("sb_secret_") && !body.includes("SUPABASE_SERVICE_ROLE_KEY"));
    console.log(`PASS invalid media path rejected ${path}`);
  }

} finally {
  server.kill("SIGTERM");
}
