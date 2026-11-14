// Prevent previously used purple/indigo accent colors from returning.
// Scope to first-party app and decorative artwork, excluding dependency files.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
const old = /(?:purple|violet|indigo|fuchsia|#8b7cff|#6551d1|#5b4bdb|#67e8f9|#0891b2|rgba\(139,\s*124,\s*255|rgba\(91,\s*75,\s*219|rgba\(103,\s*232,\s*249|rgba\(92,\s*70,\s*180|rgba\(70,\s*55,\s*130)/i;
const hits = [];
function walk(dir) {
 for (const entry of readdirSync(dir,{withFileTypes:true})) {
  const full=join(dir,entry.name);
  if(entry.isDirectory()){walk(full);continue}
  if(!/\.(?:css|tsx?|svg|mdx)$/.test(entry.name))continue;
  readFileSync(full,"utf8").split("\n").forEach((line,index)=>{
   if(old.test(line))hits.push(relative(process.cwd(),full)+":"+(index+1));
  });
 }
}
walk(join(process.cwd(),"src"));
walk(join(process.cwd(),"public"));
if(hits.length){
 console.error("Legacy purple theme tokens found:\n"+hits.join("\n"));
 process.exitCode=1;
}else console.log("Theme audit passed: no legacy purple/indigo color references.");
