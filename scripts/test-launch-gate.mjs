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
    "3195",
  ],
  {
    env: { ...process.env, CYPHERNOTES_PUBLIC_LAUNCH: "false" },
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let logs = "";
try {
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(Error("Start timeout")), 15000);
    for (const s of [server.stdout, server.stderr])
      s.on("data", (b) => {
        logs += b;
        if (logs.includes("Ready in")) {
          clearTimeout(t);
          resolve();
        }
      });
  });
  for (const path of [
    "/",
    "/about",
    "/contact",
    "/admin",
    "/api/notes/40000000-0000-4000-8000-000000000001/pages/1",
  ]) {
    const r = await fetch("http://127.0.0.1:3195" + path);
    assert.equal(r.status, 503);
    assert.equal(r.headers.get("cache-control"), "private, no-store");
    assert.match(r.headers.get("x-robots-tag"), /noindex/);
    assert.equal(await r.text(), "SMIU Notes is awaiting launch approval.");
  }
  console.log("PASS production launch gate stays closed by default");
} finally {
  server.kill("SIGTERM");
}

