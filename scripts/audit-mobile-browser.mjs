// Unauthenticated, read-only real Chromium smoke of public SMIUNotes routes.
// Never logs in, submits forms, clicks donation/notifications, or mutates data.
import assert from "node:assert/strict";
import { writeFile, mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const base = process.env.PUBLIC_BASE_URL || "https://smiunotes.com";
assert.equal(new URL(base).origin, base, "Use an origin, not a path");
assert.equal(new URL(base).protocol, "https:", "Require HTTPS");

const paths = ["/", "/browse", "/browse/semester", "/browse/department",
  "/updates", "/forum", "/contributors", "/about", "/verify"];
const widths = [375, 768, 1280];
const errors = [], checks = [];
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
try {
  for (const width of widths) {
    const context = await browser.newContext({
      viewport: { width, height: 812 }, deviceScaleFactor: 1,
      isMobile: width === 375, hasTouch: width === 375,
      userAgent: width === 375 ? "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36" : undefined,
    });
    const page = await context.newPage();
    page.on("pageerror", e => errors.push({ width, type:"pageerror", message:e.message.slice(0,240) }));
    for (const path of paths) {
      let response;
      try {
        response = await page.goto(base + path, { waitUntil:"domcontentloaded", timeout: 30000 });
        await page.waitForTimeout(500);
        const metrics = await page.evaluate(() => ({
          scrollWidth:document.documentElement.scrollWidth,
          clientWidth:document.documentElement.clientWidth,
          heading: Boolean(document.querySelector("h1")),
          title:document.title,
          body:document.body?.innerText?.slice(0,500) ?? "",
        }));
        const overflow = metrics.scrollWidth - metrics.clientWidth;
        const pass = response?.status() === 200 && metrics.heading && overflow <= 32 &&
          !/Application error: a client-side exception has occurred/i.test(metrics.body);
        checks.push({ path,width,status:response?.status()??null,
          titlePresent:Boolean(metrics.title),headingPresent:metrics.heading,
          overflowPx:overflow,pass });
        console.log(pass ? "PASS" : "FAIL",width,path,
          `HTTP=${response?.status()} heading=${metrics.heading} overflow=${overflow}px`);
      } catch(e) {
        checks.push({path,width,pass:false,error:e.message.slice(0,240)});
        console.error("FAIL",width,path,e.message.slice(0,240));
      }
    }
    await context.close();
  }
} finally { await browser.close(); }
await mkdir("reports",{recursive:true});
await writeFile("reports/mobile-browser-audit.json",JSON.stringify({
  base,at:new Date().toISOString(),checks,errors
},null,2));
console.log(`BROWSER_RESULT checks=${checks.length} failures=${checks.filter(c=>!c.pass).length} pageErrors=${errors.length}`);
if (checks.some(c=>!c.pass) || errors.some(e=>/hydration|unhandled|Cannot read properties|Minified React error/i.test(e.message))) process.exitCode=1;
