// Fail builds if the retired visible brand is reintroduced into application source.
// Deliberately case-sensitive: legacy internal environment variables, session keys,
// and project identifiers must remain stable for backwards compatibility.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const findings = [];
function walk(dir) {
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, item.name);
    if (item.isDirectory()) { walk(path); continue; }
    if (!/\.(tsx?|mdx)$/.test(item.name)) continue;
    readFileSync(path, "utf8").split("\n").forEach((line, index) => {
      if (line.includes("CypherNotes")) {
        findings.push(relative(process.cwd(), path) + ":" + (index + 1));
      }
    });
  }
}
walk(join(process.cwd(), "src"));
if (findings.length) {
  console.error("Retired public brand found in source:\n" + findings.join("\n"));
  process.exitCode = 1;
} else {
  console.log("Brand audit passed: no visible CypherNotes strings in application source.");
}
