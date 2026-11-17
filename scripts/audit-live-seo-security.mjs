// Read-only live security and SEO assertions; no authentication or writes.
import assert from "node:assert/strict";
const origin = "https://smiunotes.com", checks=[];
async function get(path,{redirect="follow"}={}) {
  const r=await fetch(origin+path,{redirect,signal:AbortSignal.timeout(20000),
    headers:{"User-Agent":"SMIUNotes-SEO-Security-Audit/2026-11-17"}});
  return {r,body:await r.text()};
}
function check(label,condition,details="") {
  checks.push({label,ok:Boolean(condition),details});
  console.log(condition?"PASS":"FAIL",label,details);
}
const publicPages=["/","/browse","/browse/semester","/browse/department",
"/browse/subject","/browse/lecturer","/updates","/contributors","/forum",
"/support","/about","/contact","/privacy","/disclaimer"];
for (const path of publicPages) {
  try {
    const {r,body}=await get(path);
    const expected=new URL(path,origin).href;
    const canonical=body.match(/<link\b[^>]*rel="canonical"[^>]*>/i)?.[0]||
      body.match(/<link\b[^>]*href="[^"]+"[^>]*rel="canonical"[^>]*>/i)?.[0]||"";
    const href=canonical.match(/href="([^"]+)"/)?.[1];
    const absolute=href?new URL(href,origin).href:null;
    const robotHeader=r.headers.get("x-robots-tag")||"";
    check("public "+path,r.status===200,"HTTP "+r.status);
    check("canonical "+path,absolute===expected,absolute||"missing");
    check("indexable "+path,!/\bnoindex\b/i.test(robotHeader) &&
      !/<meta\b[^>]*name="robots"[^>]*content="[^"]*noindex/i.test(body),"robots OK");
  } catch(e) {check("public "+path,false,String(e.message).slice(0,100));}
}
for (const path of ["/admin","/staff","/profile","/verify","/recover",
"/notifications","/login"]) {
  try {
    const {r,body}=await get(path,{redirect:"manual"});
    const robots=r.headers.get("x-robots-tag")||"";
    const denied=[301,302,303,307,308,401,403,404].includes(r.status);
    const noindex=/\bnoindex\b/i.test(robots) ||
      /<meta\b[^>]*name="robots"[^>]*content="[^"]*noindex/i.test(body);
    check("protected "+path,denied||noindex,"HTTP="+r.status+" noindex="+noindex);
  } catch(e) {check("protected "+path,false,e.message.slice(0,100));}
}
const {r:rr,body:robots}=await get("/robots.txt");
check("robots txt",rr.status===200&&/User-agent:/i.test(robots));
check("robots blocks private routes",
 ["/admin","/staff","/api","/verify","/profile"].every(x=>
 robots.split("\n").some(line=>line.trim()===`Disallow: ${x}`)));
const {r:sr,body:sitemap}=await get("/sitemap.xml");
const urls=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
check("sitemap XML",sr.status===200&&/<urlset/.test(sitemap));
check("sitemap URLs canonical host",urls.length>=10&&urls.every(url=>url.startsWith(origin+"/")),"total="+urls.length);
check("sitemap no protected URLs",!urls.some(url=>/\/(?:admin|staff|profile|verify|recover|api)(?:\/|$)/.test(new URL(url).pathname)));
check("sitemap has updates listing",urls.includes(origin+"/updates"));
check("sitemap no duplicates",new Set(urls).size===urls.length);

const sitemapNotes=urls.filter(x=>new URL(x).pathname.startsWith("/notes/"));
const sitemapArticles=urls.filter(x=>new URL(x).pathname.startsWith("/updates/"));
console.log("SITEMAP_CONTENT",JSON.stringify({notes:sitemapNotes.length,articles:sitemapArticles.length,static:urls.length-sitemapNotes.length-sitemapArticles.length}));
for(const url of [...sitemapNotes.slice(0,4),...sitemapArticles.slice(0,4)]) {
  const path=new URL(url).pathname;
  const {r,body}=await get(path);
  const canonicalTag=body.match(/<link\\b[^>]*rel="canonical"[^>]*>/i)?.[0]||
    body.match(/<link\\b[^>]*href="[^"]+"[^>]*rel="canonical"[^>]*>/i)?.[0]||"";
  const href=canonicalTag.match(/href="([^"]+)"/)?.[1];
  check("sitemap article page "+path,r.status===200,"HTTP "+r.status);
  check("article canonical "+path,href&&new URL(href,origin).href===url,href||"missing");
}
const filtered=await get("/browse?q=programming");
check("filtered browse noindex",/noindex/i.test(filtered.body)||/noindex/i.test(filtered.r.headers.get("x-robots-tag")||""));

const home=await get("/");
for(const [header,test] of [
  ["content-security-policy",v=>v.includes("frame-ancestors 'none'")&&v.includes("object-src 'none'")],
  ["x-content-type-options",v=>v==="nosniff"],
  ["x-frame-options",v=>v==="DENY"],
  ["referrer-policy",v=>v.includes("strict-origin-when-cross-origin")],
  ["strict-transport-security",v=>/max-age=\d{6,}/.test(v)]])
  check("header "+header,test(home.r.headers.get(header)||""));
check("no x-powered-by",!home.r.headers.has("x-powered-by"));
for(const path of ["/.env","/.env.local","/.git/config","/.vercel/project.json"]) {
 const {r,body}=await get(path,{redirect:"manual"});
 check("private path blocked "+path,[401,403,404,410].includes(r.status)&&
 !/(?:SERVICE_ROLE|R2_SECRET|PRIVATE KEY)/i.test(body),"HTTP "+r.status);
}
console.log(JSON.stringify({checked:checks.length,failed:checks.filter(x=>!x.ok)},null,2));
if(checks.some(x=>!x.ok))process.exitCode=1;
