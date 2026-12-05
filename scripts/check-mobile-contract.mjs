#!/usr/bin/env node
/**
 * The website owns the canonical mobile public/student capability manifest.
 * Reject a manifest that advertises endpoints which do not exist in source.
 * This does not substitute for RLS, Android widget or real-device testing.
 */
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";

const root = new URL("../", import.meta.url);
const manifest = JSON.parse(readFileSync(
  new URL("public/mobile-contract/v1.json", root), "utf8"));

assert.equal(manifest.schema, "smiunotes.mobile-contract.v1");
assert.equal(manifest.minimum_android_contract, 1);
assert.ok(Number.isSafeInteger(manifest.revision) && manifest.revision > 0);
assert.equal(manifest.api_base, "/api/mobile/v1");

const canonicalFeatures = [
  "public_notes", "public_updates", "public_community",
  "contributors_directory", "student_auth", "student_profile",
  "student_verification", "mentorship", "study_library", "support", "contact",
  "notifications", "notification_preferences", "profile_settings",
  "public_policies",
];

assert.ok(Array.isArray(manifest.features));
assert.equal(new Set(manifest.features).size, manifest.features.length);
for (const item of canonicalFeatures) {
  assert.ok(manifest.features.includes(item), "Missing core student feature: " + item);
}
assert.ok(Array.isArray(manifest.endpoints));
assert.equal(new Set(manifest.endpoints).size, manifest.endpoints.length);
for (const endpoint of manifest.endpoints) {
  assert.ok(/^\/api\/mobile\/v1(?:\/[-a-z]+)?(?:\?kind=(?:notes|updates))?$/.test(endpoint),
    "Invalid public mobile endpoint syntax: " + endpoint);
  const relative = endpoint.split("?")[0].replace(/^\//, "");
  const route = new URL("src/app/" + relative + "/route.ts", root);
  assert.ok(existsSync(route), "Manifest references non-existent mobile route: " + endpoint);
}
// Catch newly introduced public v1 mobile routes even if their developer
// forgets to update the canonical manifest. Internal server-only workers
// are deliberately excluded.
const apiDir = new URL("src/app/api/mobile/v1/", root);
function allRoutes(directory) {
  const found = [];
  for (const entry of readdirSync(directory)) {
    if (entry === "internal") continue;
    const path = new URL(entry + "/", directory);
    if (statSync(new URL(entry, directory)).isDirectory()) {
      found.push(...allRoutes(path));
    } else if (entry === "route.ts") {
      const raw = directory.pathname.slice(apiDir.pathname.length);
      const relative = raw.endsWith("/") ? raw.slice(0, -1) : raw;
      found.push(relative ? "/api/mobile/v1/" + relative : "/api/mobile/v1");
    }
  }
  return found;
}
// These authenticated routes belong to the separate Contributor app.
const contributorRoutes = new Set([
  "/api/mobile/v1/contributor-media",
  "/api/mobile/v1/contributor-notes/[id]",
  "/api/mobile/v1/contributor-render",
  "/api/mobile/v1/contributor-workspace",
]);
const implementedRoutes = new Set(allRoutes(apiDir).filter(route => !contributorRoutes.has(route)));
const declaredRoutes = new Set(manifest.endpoints.map(e => e.split("?")[0]));
assert.deepEqual([...declaredRoutes].sort(), [...implementedRoutes].sort(),
  "Website mobile API routes have changed; update canonical manifest and Android");
assert.deepEqual(manifest.policies, {
  public_browsing: true,
  account_actions_require_login: true,
  account_identity_server_owned: true,
  admin_contributor_editor_dashboards_in_app: false,
  notes_broadcast_push: false,
});
console.log("PASS canonical mobile contract matches available website routes and safety policy");
