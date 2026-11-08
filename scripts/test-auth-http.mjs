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
  for (const [path, marker] of [
    ["/", "Latest notes"],
    ["/about", "About CypherNotes"],
    ["/contact", "Contact the team"],
    ["/disclaimer", "Disclaimer"],
    ["/privacy", "Privacy notice"],
    ["/browse", "Filter published notes"],
    ["/browse/semester", "Semester 8"],
    ["/browse/department", "Browse by department"],
    ["/browse/subject", "Browse by subject"],
    ["/browse?q=cyphernotes-no-match-3f18ab", "No matching notes yet"],
    ["/browse?q=the%20and", "No matching notes yet"],
    ["/browse?q=%25%25%25", "No matching notes yet"],
    ["/browse?semester=9", "Choose a semester from 1 to 8."],
    ["/browse?q=a&q=b", "Each filter must have one value."],
    ["/browse?page=9999", "No matching notes yet"],
  ]) {
    const response = await fetch("http://127.0.0.1:3190" + path);
    const body = await response.text();
    assert.equal(response.status, 200);
    assert.ok(body.includes(marker), `Missing ${marker} on ${path}`);
    assert.ok(
      !body.includes("temporarily unavailable"),
      `Backend unavailable on ${path}`,
    );
    assert.ok(
      !body.includes("storage/v1/object/sign") && !body.includes("sb_secret_"),
      "Browse exposed signed media or credentials",
    );
    console.log(`PASS public ${path}`);
  }
  const invalidDirectory = await fetch("http://127.0.0.1:3190/browse/unknown");
  const invalidBody = await invalidDirectory.text();
  assert.ok(
    invalidDirectory.status === 404 ||
      invalidBody.includes("NEXT_HTTP_ERROR_FALLBACK;404"),
  );
  const literal = await fetch(
    "http://127.0.0.1:3190/browse?q=%3Cscript%3Ealert(1)%3C%2Fscript%3E",
  );
  const literalBody = await literal.text();
  assert.ok(
    !literalBody.includes("<script>alert(1)</script>"),
    "Search HTML injection",
  );
  assert.ok(literalBody.includes("No matching notes yet"));
  console.log("PASS unknown directory and escaped literal search");
  const login = await fetch("http://127.0.0.1:3190/login");
  const html = await login.text();
  assert.equal(login.status, 200);
  assert.ok(
    html.includes('name="email"') && html.includes('name="password"'),
    "Login form missing",
  );
  assert.ok(
    !html.includes("service_role") && !html.includes("sb_secret_"),
    "Privileged key text in response",
  );
  console.log("PASS login form renders without privileged keys");
  const worker = await fetch("http://127.0.0.1:3190/pdfjs/pdf.worker.min.mjs");
  assert.equal(worker.status, 200);
  assert.match(worker.headers.get("content-type") ?? "", /javascript/);
  console.log("PASS pinned PDF worker served locally");
  for (const path of [
    "/api/notes/not-a-uuid/pages/1",
    "/api/notes/40000000-0000-4000-8000-000000000001/pages/999",
  ]) {
    const result = await fetch("http://127.0.0.1:3190" + path);
    assert.equal(result.status, 404);
    assert.equal(result.headers.get("cache-control"), "private, no-store");
  }
  console.log("PASS viewer rejects malformed IDs and page numbers");
} finally {
  server.kill("SIGTERM");
}
