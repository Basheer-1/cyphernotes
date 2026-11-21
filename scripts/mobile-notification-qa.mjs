#!/usr/bin/env node
// Usage: MOBILE_QA_ORIGIN=https://isolated-preview.example.com node scripts/mobile-notification-qa.mjs
// Optional: MOBILE_QA_TOKEN_A and MOBILE_QA_TOKEN_B are *dedicated staging* users.
// Never commit tokens or run this against production. Requires device-accessible authorized HTTPS preview.
const urlText = process.env.MOBILE_QA_ORIGIN ?? "";
const origin = new URL(urlText || "https://invalid.local");
if (!urlText || origin.protocol !== "https:" || origin.username || origin.password ||
  origin.search || origin.hash || origin.pathname !== "/" ||
  (origin.hostname === "smiunotes.com" || origin.hostname.endsWith(".smiunotes.com"))) {
  console.error("BLOCKED: specify an isolated HTTPS non-production MOBILE_QA_ORIGIN.");
  process.exit(2);
}
const endpoint = new URL("/api/mobile/v1/notifications", origin);
const validToken = (value) => typeof value === "string" && /^[A-Za-z0-9._-]{30,4096}$/.test(value);
async function call(method, token, body) {
  const response = await fetch(endpoint, {
    method,
    redirect: "manual",
    headers: {
      "Accept": "application/json",
      ...(token ? { "Authorization": "Bearer " + token } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(12000),
  });
  const contentType = response.headers.get("content-type") ?? "";
  if (response.status >= 300 && response.status < 400 ||
      contentType.includes("text/html")) {
    throw new Error("Preview protection/redirect detected. Use approved authenticated staging access; do NOT disable protection.");
  }
  if (!contentType.includes("application/json")) {
    throw new Error("Non-JSON API response (HTTP " + response.status + ")");
  }
  return { status: response.status, json: await response.json() };
}
function assert(condition, message) {
  if (!condition) throw Error(message);
}
try {
  const guest = await call("GET");
  assert(guest.status === 401 || guest.status === 503,
    "Guest GET should be denied (401) or feature gated (503). Got " + guest.status);
  console.log("PASS guest GET denied; server gate:", guest.status);
  const unauthMutation = await call("POST", undefined, { op: "clear" });
  assert([401, 503].includes(unauthMutation.status), "Guest mutation must not succeed");
  console.log("PASS guest mutation denied:", unauthMutation.status);
  const tokenA = process.env.MOBILE_QA_TOKEN_A;
  const tokenB = process.env.MOBILE_QA_TOKEN_B;
  if (!validToken(tokenA) || !validToken(tokenB) || tokenA === tokenB) {
    if (process.env.MOBILE_QA_REQUIRE_AUTH === "true") {
      throw new Error("Two distinct valid staging tokens required for full authenticated QA.");
    }
    console.log("NOT TESTED: authenticated cross-user acceptance requires two distinct isolated staging tokens.");
    process.exit(0);
  }
  const [a, b] = await Promise.all([call("GET", tokenA), call("GET", tokenB)]);
  assert(a.status === 200 && b.status === 200,
    "Both staging accounts must have accepted mobile grants; got " + a.status + "/" + b.status);
  assert(Array.isArray(a.json.items) && Array.isArray(b.json.items),
    "Authenticated inbox JSON malformed");
  const idsA = new Set(a.json.items.map(n => n.id));
  const idsB = new Set(b.json.items.map(n => n.id));
  assert([...idsA].every(id => !idsB.has(id)), "Cross-account inbox ID overlap!");
  console.log("PASS distinct own-inbox lists for two verified staging accounts");
  const foreignUnread = b.json.items.find(n => idsB.has(n.id) && n.read_at === null);
  const otherId = foreignUnread?.id;
  if (!otherId) {
    if (process.env.MOBILE_QA_REQUIRE_AUTH === "true") {
      throw new Error("Account B must have an unread notification fixture for cross-account write test.");
    }
    console.log("NOT TESTED: foreign-notification mutation (account B has no unread notification fixture).");
    process.exit(0);
  }
  const crossWrite = await call("POST", tokenA, { op: "read", id: otherId });
  assert([200, 403, 404].includes(crossWrite.status), "Unexpected foreign read status " + crossWrite.status);
  // Existing RPC may intentionally return 200 for 0 affected rows; validate B's row still unread instead.
  const afterB = await call("GET", tokenB);
  const original = b.json.items.find(n => n.id === otherId);
  const after = afterB.json.items.find(n => n.id === otherId);
  assert(after && original.read_at === null && after.read_at === null,
    "Cross-user mutation modified account B unread notification!");
  console.log("PASS account A cannot mutate B's notification");
} catch (error) {
  console.error("FAIL staging QA:", error instanceof Error ? error.message : String(error));
  process.exit(1);
}
