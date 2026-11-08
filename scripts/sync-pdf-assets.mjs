import { cpSync, mkdirSync, copyFileSync } from "node:fs";
mkdirSync("public/pdfjs", { recursive: true });
copyFileSync(
  "node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs",
  "public/pdfjs/pdf.worker.min.mjs",
);
for (const folder of ["cmaps", "standard_fonts", "wasm", "iccs"])
  cpSync(`node_modules/pdfjs-dist/${folder}`, `public/pdfjs/${folder}`, {
    recursive: true,
  });
copyFileSync("node_modules/pdfjs-dist/LICENSE", "public/pdfjs/LICENSE");
console.log("Synced pinned PDF.js assets.");
