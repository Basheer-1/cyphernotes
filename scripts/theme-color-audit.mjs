import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
const matches = [];
function walk(dir) {
 for (const e of readdirSync(dir, { withFileTypes: true })) {
  const p = join(dir, e.name);
  if (e.isDirectory()) { walk(p); continue; }
  if (!/\.(tsx?|css|svg|mdx)$/.test(e.name)) continue;
  const lines = readFileSync(p,"utf8").split("\n");
  lines.forEach((line,index)=>{
   if (/(?:purple|violet|indigo|fuchsia|cyan|pink|#[a-fA-F0-9]{3,8}|rgba?\(|hsla?\(|bg-(?:red|blue|emerald|amber|sky|green)-|text-(?:red|blue|emerald|amber|sky|green)-)/i.test(line)) {
    matches.push(relative(process.cwd(),p)+":"+(index+1)+": "+line.trim().slice(0,190));
   }
  });
 }
}
walk(join(process.cwd(),"src"));
walk(join(process.cwd(),"public"));
console.log("COLOR_AUDIT_MATCHES "+matches.length);
matches.forEach(x=>console.log("COLOR_AUDIT "+x));
