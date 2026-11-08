// Optional audit tools live outside application dependencies. See PRODUCTION.md.
import { spawn } from "node:child_process";
import { writeFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
const { chromium } = await import(process.env.CYPHERNOTES_PLAYWRIGHT_MODULE);
const AxeBuilder = (await import(process.env.CYPHERNOTES_AXE_MODULE)).default;
const lighthouse = (await import(process.env.CYPHERNOTES_LIGHTHOUSE_MODULE))
  .default;
const origin = "http://127.0.0.1:3194";
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3194",
  ],
  {
    env: { ...process.env, CYPHERNOTES_PUBLIC_LAUNCH: "true" },
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let logs = "",
  browser;
const results = [];
try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("Server timeout")), 20000);
    for (const stream of [server.stdout, server.stderr])
      stream.on("data", (b) => {
        logs += b;
        if (logs.includes("Ready in")) {
          clearTimeout(timer);
          resolve();
        }
      });
    server.once("exit", (code) => {
      clearTimeout(timer);
      reject(Error(`Server exited ${code}`));
    });
  });
  browser = await chromium.launch({
    headless: true,
    args: ["--remote-debugging-port=9223"],
  });
  for (const theme of process.env.CYPHERNOTES_LIGHTHOUSE_ONLY
    ? []
    : ["dark", "light"]) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    await context.addInitScript(
      (theme) => localStorage.setItem("cypher-theme", theme),
      theme,
    );
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    for (const path of [
      "/",
      "/browse",
      "/about",
      "/contact",
      "/disclaimer",
      "/privacy",
      "/login",
    ]) {
      await page.goto(origin + path, { waitUntil: "networkidle" });
      const axe = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      results.push({
        path,
        theme,
        violations: axe.violations.map((v) => ({
          id: v.id,
          impact: v.impact,
          nodes: v.nodes.map((n) => ({
            target: n.target,
            summary: n.failureSummary,
          })),
        })),
      });
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        `Overflow ${path}`,
      );
    }
    results.push({ theme, pageErrors: errors });
    await context.close();
  }
  for (const path of process.env.CYPHERNOTES_AXE_ONLY
    ? []
    : (process.env.CYPHERNOTES_AUDIT_PATHS?.split(",") ?? [
        "/",
        "/browse",
        "/about",
        "/contact",
      ])) {
    const run = await lighthouse(origin + path, {
      port: 9223,
      output: "json",
      logLevel: "error",
      onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
      formFactor: "mobile",
    });
    const scores = Object.fromEntries(
      Object.entries(run.lhr.categories).map(([k, v]) => [
        k,
        Math.round(v.score * 100),
      ]),
    );
    results.push({
      path,
      mobileLighthouse: scores,
      metrics: Object.fromEntries(
        [
          "first-contentful-paint",
          "largest-contentful-paint",
          "total-blocking-time",
          "cumulative-layout-shift",
          "server-response-time",
        ].map((k) => [k, run.lhr.audits[k]?.numericValue]),
      ),
    });
    console.log(path, scores);
  }
  await mkdir("reports", { recursive: true });
  await writeFile(
    `reports/browser-audit${process.env.CYPHERNOTES_AUDIT_SUFFIX ?? ""}.json`,
    JSON.stringify(
      {
        date: new Date().toISOString(),
        environment:
          "local production server; real Supabase metadata; live Turnstile widget not configured in this local audit process",
        results,
      },
      null,
      2,
    ),
  );
  console.log(
    JSON.stringify(
      results.filter((r) => r.violations?.length || r.pageErrors?.length),
    ),
  );
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
