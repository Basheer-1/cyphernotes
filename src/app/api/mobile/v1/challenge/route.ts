import { mobileAuthReady } from "@/lib/mobile-auth/ready";
import { NextResponse } from "next/server";

/**
 * Browser-hosted mobile Turnstile widget. WebView collects a short-lived proof
 * and passes it through a JS channel; /auth validates via Siteverify.
 * No secret or student identity is ever embedded in this page.
 */
export async function GET(request: Request) {
  const purpose = new URL(request.url).searchParams.get("purpose");
  const action = purpose === "contact" ? "contact" : "mobile_login";
  const key = purpose === "contact"
    ? (process.env.TURNSTILE_SITE_KEY ?? "")
    : (process.env.MOBILE_TURNSTILE_SITE_KEY ?? "");
  const hostname = process.env.MOBILE_AUTH_TURNSTILE_HOSTNAME ?? "";
  if (!/^[a-zA-Z0-9_-]{10,150}$/.test(key) ||
      !mobileAuthReady() ||
      !hostname) {
    return NextResponse.json(
      { error: "Mobile challenge is unavailable." },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>SMIUNotes security verification</title>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" async defer></script>
<style>body{font-family:system-ui,sans-serif;margin:0;padding:30px;color:#123052;background:#f4f7fb}
main{max-width:380px;margin:auto;text-align:center}#widget{margin:24px auto;display:flex;justify-content:center}
small{color:#51647b}</style></head>
<body><main><h3>Confirm you're human</h3><div id="widget"></div>
<small>SMIUNotes only uses this verification to protect student accounts.</small>
</main>
<script>
function solved(value) {
 if(typeof value==="string" && value.length>=10 && value.length<=2048 &&
    window.TurnstileBridge &&
    typeof window.TurnstileBridge.postMessage==="function") {
   window.TurnstileBridge.postMessage(value);
 }
}
function startWidget(){
 if(!window.turnstile){setTimeout(startWidget,250);return;}
 window.turnstile.render("#widget",{
   sitekey:${JSON.stringify(key)},
   action:${JSON.stringify(action)},
   callback:solved,
   "error-callback":function(){},
   "expired-callback":function(){}
 });
}
startWidget();
</script></body></html>`;
  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; script-src 'unsafe-inline' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; connect-src https://challenges.cloudflare.com; style-src 'unsafe-inline' https://challenges.cloudflare.com; img-src 'self' data: https://challenges.cloudflare.com",
    },
  });
}
