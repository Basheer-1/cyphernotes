// Public read-only smoke checks; no authentication, credentials or user records.
// Run: node scripts/audit-public-http.mjs https://smiunotes.com
import assert from "node:assert/strict";

const origin = process.argv[2] || "https://smiunotes.com";
assert.equal(new URL(origin).protocol, "https:", "HTTPS required");
assert.equal(new URL(origin).origin, origin, "Pass origin only, not a path");
const results = [];
async function get(path, follow = true) {
  const res = await fetch(origin + path, {
    method: "GET", redirect: follow ? "follow" : "manual",
    headers: { "User-Agent": "SMIUNotesSecuritySmoke/1.0" },
    signal: AbortSignal.timeout(20000),
  });
  return res;
}
function record(name, passed, details) {
  results.push({name, passed, details});
  if (!passed) console.error("FAIL", name, details);
  else console.log("PASS", name, details);
}
const home = await get("/");
const html = await home.text();
const protectedByVercel = /vercel authentication|deployment protection/i.test(html) || home.status === 401 || home.status === 403;
if (protectedByVercel) throw new Error("Target is protected: run against the public custom domain, not a protected preview.");
record("Home responds", home.ok && /<html[\s>]/i.test(html), `status=${home.status}`);
for (const [key, valid] of [
  ["content-security-policy", v => v.includes("frame-ancestors 'none'") && v.includes("object-src 'none'")],
  ["x-content-type-options", v => v === "nosniff"],
  ["x-frame-options", v => v === "DENY"],
  ["strict-transport-security", v => /max-age=\d{6,}/.test(v)],
  ["referrer-policy", v => v.includes("strict-origin-when-cross-origin")],
]) {
  const actual = home.headers.get(key) || "";
  record(`Header ${key}`, Boolean(valid(actual)), actual ? "configured" : "missing");
}
record("Framework header removed", !home.headers.has("x-powered-by"), "X-Powered-By not present");
const robots = await get("/robots.txt");
const robotsText = await robots.text();
record("robots.txt", robots.ok && /User-agent:/i.test(robotsText) && /Sitemap:/i.test(robotsText), `status=${robots.status}`);
const sitemap = await get("/sitemap.xml");
const xml = await sitemap.text();
record("sitemap.xml", sitemap.ok && /<urlset\b/i.test(xml) && xml.includes("https://smiunotes.com/"), `status=${sitemap.status}`);
const updates = await get("/updates");
const updateHtml = await updates.text();
record("Public updates", updates.ok && /<h1\b/i.test(updateHtml), `status=${updates.status}`);
const forbiddenPaths = [
  "/.env", "/.env.local", "/.git/config", "/.vercel/project.json",
  "/api/admin/student-card/00000000-0000-4000-8000-000000000000",
];
for (const path of forbiddenPaths) {
  const res = await get(path, false);
  const body = await res.text();
  const denied = [301,302,303,307,308,401,403,404,405,410].includes(res.status);
  record(`No public access to ${path}`, denied, `status=${res.status}`);
  if (/(?:SUPABASE_SERVICE_ROLE_KEY|R2_SECRET_ACCESS_KEY|BEGIN PRIVATE KEY)/.test(body)) {
    record(`No secret exposed on ${path}`, false, "credential pattern in response (not printed)");
  }
}
const failures = results.filter(r => !r.passed);
console.log(JSON.stringify({origin,checks:results.length,failed:failures.length,results},null,2));
if (failures.length) process.exitCode = 1;
