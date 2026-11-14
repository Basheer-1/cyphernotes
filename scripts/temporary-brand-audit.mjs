import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

function walk(dir) {
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, item.name);
    if (item.isDirectory()) { walk(path); continue; }
    if (!/\.(tsx?|mdx|json)$/.test(item.name)) continue;
    const lines = readFileSync(path, "utf8").split("\n");
    lines.forEach((line, index) => {
      if (/cypher[ -]?notes/i.test(line)) {
        const text = line.trim().replace(/\s+/g, " ");
        console.log("BRAND_AUDIT " + relative(process.cwd(), path) + ":" + (index + 1) + ": " + text.slice(0, 240));
      }
    });
  }
}
walk(join(process.cwd(), "src"));
