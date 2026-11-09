import { readdir, readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
const ignored = new Set([
  "node_modules",
  ".git",
  ".next",
  ".temp",
  ".branches",
]);
const failures = [];
const patterns = [
  /sb_secret_[A-Za-z0-9_-]{20,}/g,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g,
  /\b(?:ghp_|github_pat_)[A-Za-z0-9_]{25,}/g,
];
async function scan(dir, bundle = false) {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    if (
      ignored.has(item.name) ||
      (item.name.startsWith(".env") && item.name !== ".env.example")
    )
      continue;
    const path = dir + "/" + item.name;
    if (item.isDirectory()) await scan(path, bundle);
    else if (
      /\.(?:tsx?|mjs|cjs|json|md|sql|ya?ml|js|py)$/.test(path) ||
      item.name === ".env.example"
    ) {
      const text = await readFile(path, "utf8");
      if (
        patterns.some((p) => {
          p.lastIndex = 0;
          return p.test(text);
        })
      )
        failures.push(path);
      for (const jwt of text.match(
        /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,
      ) ?? []) {
        try {
          if (
            JSON.parse(Buffer.from(jwt.split(".")[1], "base64url")).role ===
            "service_role"
          )
            failures.push(path);
        } catch {}
      }
    }
  }
}
await scan(".");
try {
  await scan(".next/static", true);
} catch {}
const tracked = spawnSync("git", ["ls-files", "-z"], { encoding: "utf8" });
if (tracked.status === 0) {
  for (const path of tracked.stdout.split("\0"))
    if (/(^|\/)\.env(?!\.example$)/.test(path)) failures.push(path);
}
console.log(
  JSON.stringify({
    result: failures.length ? "FAIL" : "PASS",
    flaggedPaths: [...new Set(failures)],
    scope:
      "source/export and current static bundle; known privileged key patterns",
    gitIndex:
      tracked.status === 0
        ? "checked"
        : "no repository present; remote history requires GitHub access",
  }),
);
if (failures.length) process.exitCode = 1;
