# Milestone 9 — production readiness and release gate

**Status: protected readiness build deployed; public launch not approved.**
Milestone 8 passed all 12 owner tests and was approved. This is a preparation
checkpoint, not final deployment acceptance. No v2/v3 feature has been added.

## Completed preparation

- Dependency audit: zero npm advisories in the installed locked dependency tree.
- Hosted inspection: all eight application tables have RLS; both Storage buckets
  are private. Original PDFs are 20 MiB maximum, page images 1 MiB each. One
  confirmed Auth user has the admin role. Existing ownership and publication
  rules are retained; contributors read their own originals for draft conversion.
- Known-key pattern scan covers source, exported files and the current static
  client bundle. No privileged credential found. No prior project Git history
  was present in the supplied workspace; remote history is not certified.
- Turnstile client and server verification are implemented, including expected
  hostname/action and fail-closed behavior. Owner configured live widget credentials; valid human acceptance is pending.
- The deployed migration closes the old direct anonymous contact-RPC path and grants
  submission only to the Edge Function's service credential after CAPTCHA checks.
- Persistent viewer budgets are deployed: global 60 manifests/240 page requests per
  minute, half those amounts per note, and 5,000 reads total per day. Counters are
  transactional/database-backed, not process memory or browser-only limits.
- Streamed request bodies are byte-bounded in both Edge Functions. Viewer TTL is
  fixed at 60 seconds, with no arbitrary bucket/path/expiry input.
- Production launch defaults off. Proxy returns 503/no-store/noindex until the
  owner explicitly authorizes `CYPHERNOTES_PUBLIC_LAUNCH=true`. It does not protect
  already existing direct Supabase endpoints, which retain RLS/Edge checks.
- Baseline security headers, iframe denial, no-sniff, referrer policy, HSTS and
  browser permission restrictions are configured. Production CSP has no eval.
- White-on-purple small buttons use a darker fill within the existing palette.
  Layout, glass styling, text accents and dark/light theme remain.
- Browse filters/results now stream independently with reserved loading space.
  No private data or note results were moved into a shared cache.
- GitHub verification workflow uses read-only permissions and pinned action SHAs;
  it runs audits, type checks, database/unit tests and a build, not auto-release.

## Current external state

- GitHub: the owner created the empty private `Basheer-1/cyphernotes` repository.
  Private visibility and administrator/push access were verified through GitHub.
  Source uploaded and verified at commit `ca108caefc145a94797b908f73b031f43832f1dc`.
  No automatic public release is configured.
- Vercel: empty `cyphernotes` project, ID
  `prj_wvB0XnUm1BThDbIBUDYNBjLH3RIQ`, account/team
  `team_dGnuiSHOgZpGDAr9oJ7LAi7z`. Owner confirmed team consent; settings update
  succeeded. Node 24.x and Singapore (`sin1`) are configured. Deployment protection
  remains enabled (`all_except_custom_domains`). The launch gate remains closed.
- Existing Supabase project remains `qwfofzydcypusgylukdr`, named CypherNotes
  Development. Ten migrations are applied, including
  `20261108154646_production_security`. `contact-intake` version 1 and `note-media`
  version 5 are ACTIVE. Both validate their own access with verify_jwt=false.
- Live negative contact checks passed: invalid token HTTP 403; anonymous direct
  contact RPC HTTP 401. Both buckets remain private, signed WebP TTL/real expiry
  passed, and the page request created persistent viewer counters. A valid human
  challenge and replay/hostname/action acceptance are still pending.
- Owner saved Turnstile credentials directly. Vercel site key is Production-only.
  Secret values were not read. Never place the secret in Vercel or the repository.

### Owner confirmation and protected deployment

The owner and Vercel API confirmed Hobby on 8 November 2026. The Vercel GitHub
installation for `Basheer-1` is now verified with restricted repository access.
The first protected deployment was READY from commit
`781dfbd33b49f83f596a24eb0133329571010ed1`:

- Deployment: `dpl_3cepLkBD6VMqnejvQda3zZossZKH`
- URL: https://cyphernotes-cgsz9qvqe-muhammadbasheer600-1622.vercel.app
- Production alias: https://cyphernotes.vercel.app
- Additional alias: https://cyphernotes-muhammadbasheer600-1622.vercel.app
- Node 24, Functions in Singapore, Vercel Authentication protection retained.
- Public launch remains false. Authenticated deployment fetch returned HTTP 503,
  `private, no-store`, and `noindex, nofollow`; no site content was served.
  This is not a public launch or final acceptance.

## Environment map — never paste secrets into chat or Git

| Variable | Location | Visibility / purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel Preview/Production | Public project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Vercel Preview/Production | Public API key; RLS controls access |
| `TURNSTILE_SITE_KEY` | Vercel Preview/Production | Public widget key, passed to the browser |
| `CYPHERNOTES_PUBLIC_LAUNCH` | Vercel | Non-secret; keep `false` until explicit launch approval |
| `TURNSTILE_SECRET_KEY` | Supabase Edge Function secrets only | Private Cloudflare Siteverify credential |
| `TURNSTILE_ALLOWED_HOSTNAMES` | Supabase Edge secrets | Comma-separated exact approved hostnames, without scheme/path/port |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase built-in Edge environment | Built-in privileged runtime values; never copy into Next.js |

Do not prefix any private key with NEXT_PUBLIC_. Do not use Cloudflare dummy keys
in production. There is no request-header/test-token bypass in the deployed
contact verifier. Unit/browser tests inject their upstream fixtures separately.

## Cloudflare setup

1. Sign in at https://dash.cloudflare.com/ and open Turnstile. Choose its Free
   plan and create a managed widget for CypherNotes.
2. Once the intended Vercel hostname is known, add the exact hostname. A normal
   Vercel subdomain is sufficient; no paid domain or Cloudflare DNS migration is
   required. Use a separate testing widget for localhost rather than expanding a
   production widget's hostname permissions unnecessarily.
3. Put the **site key** in Vercel `TURNSTILE_SITE_KEY`. Put the **secret key** only
   in Supabase → Edge Functions → Secrets, together with the exact hostname list.
4. On a protected test deployment verify a legitimate message, invalid token,
   expired/replayed token, wrong hostname/action and provider outage. Confirm
   direct anonymous database submission is denied after the new migration.

Cloudflare tokens are single-use and expire after five minutes. The widget resets
when a submission fails and when the theme changes. It loads after form focus to
avoid loading third-party code before a visitor starts contacting the team.
Without configuration, contact submission is disabled, rather than bypassing
verification. The earlier Milestone 8 ZIP remains the accepted local baseline.

## Supabase production settings to review in the dashboard

Some management settings are not available through the connected database tools.
These items must be verified after the final URL is assigned:

- Site URL is the intended HTTPS production origin. Redirect allowlist contains
  only approved origins/paths, with no blanket wildcard preview permission.
- Public email signup remains disabled; staff are operator-provisioned.
- Staff account email is confirmed; passwords are strong (prefer at least 12
  characters). Verify session/JWT lifetimes and Auth brute-force limits.
- Staff roles live in staff_members, never editable user_metadata. Test revocation
  using an isolated account; do not remove the real administrator during testing.
- Leaked-password protection warning remains a known Free-plan limitation; do not
  upgrade or claim it enabled without owner authorization.
- Buckets `notes` and `note-pages` remain private. No public raw PDF URLs or new
  Storage SELECT grants for page images. Signed links can be captured until they
  expire; the system cannot prevent screenshots or all copying.
- Contact messages are admin-only. Ordinary contributors cannot read/update/delete
  the inbox; originals/drafts follow the approved owner/admin conversion model.

## Release sequence and approval

1. Finish all local tests and save current reports. Create/connect the private
   GitHub repository, inspect its actual history, and require verification checks.
2. Confirm the intended Vercel account uses Hobby without a paid trial/upgrade.
   Configure Node 24, Singapore region and environment variables; keep launch off.
3. Configure real Cloudflare credentials directly in the provider dashboards.
4. Stage a gated/protected deployment for hostname/environment testing. A default
   launch-off production deployment responds with 503 and reveals no site pages.
   Do not change launch to true on an unprotected Internet deployment for testing.
5. Coordinate migration + both Edge Functions while the website is gated:
   - apply `20261108154646_production_security.sql`; if applying with MCP, rename
     the local version to the returned hosted migration version;
   - deploy `contact-intake` and updated `note-media`, including `_shared` files;
   - both use verify_jwt=false because they perform their own authorization;
     contact requires verified CAPTCHA, media requires published/owner/admin rules.
   Verify the service-only submission and viewer-budget RPC grants.
6. Re-run real Turnstile, authenticated workflows, direct Storage/RLS/TTL tests,
   WCAG manual/automated checks and mobile Lighthouse on the protected target.
   Check URL scope and exact commit/build. Review screenshots without saving
   personal account/session data as public artifacts.
7. Present the exact deployment URL, commit, reports, remaining limitations and
   resource plan to the owner, and **ask for explicit public-launch approval**.
8. Only after approval set launch true and promote the tested production build.
   Verify public Home/Browse/reader/contact, staff sign-in/out, inbox isolation,
   headers, error logs and provider usage. Update docs with actual URLs/versions.
9. Save final ZIP and final documentation; mark Milestone 9 complete and stop.

Step 4 has a gated build; real credentials and coordinated backend rollout remain
pending. No public launch is authorized.

## Accessibility, Lighthouse and residual limits

Reports are under `reports/`. Automated axe WCAG A/AA checks found no violations
on sampled public pages in both themes before the final performance refinements.
This is not a full WCAG certification: keyboard-only/assistive technology and the
real Cloudflare widget still need final review on the protected deployment.

Mobile Lighthouse samples vary with machine load and live backend latency.
The latest post-refinement local samples were Home 97, Browse 94, About 97 and
Contact 91. Contact ranged 82–94 during earlier runs; all samples are retained
in reports rather than presenting the best number as a guarantee. Accessibility/best-practices were 100 after the
heading fix; unfiltered Browse SEO was 90. Filtered query URLs intentionally use
noindex, so their SEO score is not a public landing-page target. Do not claim a
90+ launch pass until final repeatable target measurements include real Turnstile.

CSP permits Next's inline hydration scripts/styles to preserve Cache Components
and partial prerendering; it is a baseline origin restriction, not strict nonce
CSP. Dynamic nonces cannot simply be stamped on a cached static shell. React
escapes user content; no submitted HTML is rendered as HTML. This tradeoff is
recorded for the owner's launch review, not hidden by a score or disabled check.

Viewer budgets are global/per-note, not per-person identity tracking. They bound
signing/database work but cannot stop all denial-of-service traffic or guarantee
monthly quota compliance. Edge invocations count even when rejected. Monitor
usage. Contact retains the existing three-per-email/60-site-wide hourly accepted
message cap after CAPTCHA verification. Counters survive deletion of messages.

## Free tiers reviewed (8 November 2026, PKT)

Supabase Free: 500 MB database, 1 GB files, 500,000 Edge invocations/month; current
inspected DB size about 12.3 MB. Files and image egress remain the main growth
cost. PDF rendering happens on staff devices; uploads bypass Vercel request-body
limits. Monitor uncached/cached egress and delete unused renders through guarded
Storage APIs, never direct storage.objects SQL deletion.

Turnstile Free supports managed verification; no paid CAPTCHA was selected.
Vercel Hobby is for personal/non-commercial usage, subject to its quotas and
current deployment retention limits. This v1 remains free; no paid access,
payment verification, MCQs or past-paper features have been implemented.

Sources: https://supabase.com/pricing,
https://supabase.com/docs/guides/functions/pricing,
https://developers.cloudflare.com/turnstile/plans/,
https://developers.cloudflare.com/turnstile/get-started/server-side-validation/,
https://vercel.com/docs/plans/hobby,
https://vercel.com/docs/deployment-protection.

## Reproducing the optional browser audits

Install the audit tools in a separate tools directory, not the application's
production dependencies. The measured setup used Playwright 1.56.1 / Chromium 141,
axe 4.11.0 and Lighthouse 13.0.1. After installing the matching Chromium binary,
set `CYPHERNOTES_PLAYWRIGHT_MODULE`, `CYPHERNOTES_AXE_MODULE` and
`CYPHERNOTES_LIGHTHOUSE_MODULE` to their absolute module entry paths, then run
`node scripts/audit-browser.mjs` after a build. The script binds loopback only and
sets launch=true only inside its local child process. Run performance audits
without a simultaneous build/dev server or CPU-heavy test job. Do not infer a
production performance SLA from local samples. `audit-hosted-security.mjs` is a
read-only check using public configuration and never saves signed URLs/tokens.

The local verification reports and owner guide are included in the readiness
checkpoint ZIP. They are not final post-deployment documentation or approval.

## Turnstile configuration rebuild

Deployment `dpl_G8GqVw7GKGGPb2h7xCP5NFh1dktR` uses source commit
`22a370f2ee67b3fb5289dcb799129a038c8b1cff` and picks up the configured Production
site key. Public launch remains false. Final build status is recorded separately
in reports/readiness.json. No real CAPTCHA success is claimed by negative tests.

## Protected acceptance preview

The owner confirmed production Auth URL/signup/redirect settings on 8 November
2026. This is owner confirmation, not independent inspection of dashboard-only
settings. A separate protected preview is building:

- Deployment: `dpl_jDYPsDtGnR1BNLd7fbu4nCr7nWPZ`
- Commit: `eb78efc9438665df4f0393224ba4ab3064fab972`
- Host: `cyphernotes-innnhc0e7-muhammadbasheer600-1622.vercel.app`
- Vercel API target `staging` is the preview target; `preview` is not accepted by
  this REST endpoint.
- The preview-only launch variable is true to permit private acceptance behind
  Vercel Authentication. Production stays false. Never remove protection or add
  a public custom domain to this preview. No public launch was approved.
- Public site key is scoped to Production and Preview; private Cloudflare secret
  remains only in Supabase. Add the exact preview hostname in the Cloudflare
  widget and server allowed-host list before real human CAPTCHA acceptance.

## Contact verification incident — 8 November 2026

Owner reported repeated verified-widget submissions rejected403 with no inbox row.
Edge request logs confirmed those failures before database writes. Old code erased
Siteverify details; new safe diagnostics captured Cloudflare HTTP400 with
`invalid-input-secret`. This is the confirmed configuration blocker, not proof
of token expiry or hostname failure. The current secret must be replaced in
Supabase with the current secret of the same widget whose public site key is in
Vercel. Do not read, paste, log or commit the secret. Whitespace is trimmed.

The UI now retains controlled form fields after failed actions, disables sending
until a current token exists, clears readiness on expiry/error/interaction timeout,
and remounts verification after each failed action. Provider codes on non-2xx
responses are retained in restricted logs; invalid-secret/provider outage is503,
not a misleading visitor-token403. No CAPTCHA bypass or host-check relaxation.

Remote browser request replay via bearer share-link creation was rejected by
automatic approval review. No alternate bearer link was created to bypass that
restriction. Existing Edge request logs plus isolated browser regression tests
were used. Positive hosted acceptance remains pending credential correction.

The second confirmed configuration defect is an allowed-host entry containing
literal `\n copy both hostnames` text. Exact comparison correctly rejects it.
Replace the entire variable with only comma-separated hostnames. For the updated
preview use `cyphernotes-nr5k7vhmv-muhammadbasheer600-1622.vercel.app`; add that exact
host in Cloudflare as well. Preview deployment `dpl_E7vqpHR1HEAdgBCTLkoGVyoaWHhi`
was built from `95033cddc2a507e56b0f64b1627faec35bd94a4a`; Vercel protection was
verified with a fresh unauthenticated request redirecting to Vercel sign-in.
