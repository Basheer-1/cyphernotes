# CypherNotes production readiness — 8 November 2026

**Milestone 9: Development Complete — Pending Independent Security Review.
Protected deployments exist; public launch is disabled and not approved.**

## Current deployment record

| Component | Verified state |
| --- | --- |
| Source | Private `Basheer-1/cyphernotes` repository |
| Tested application commit | `95033cddc2a507e56b0f64b1627faec35bd94a4a` |
| Protected preview | https://cyphernotes-nr5k7vhmv-muhammadbasheer600-1622.vercel.app |
| Preview deployment | `dpl_E7vqpHR1HEAdgBCTLkoGVyoaWHhi`, READY |
| Intended production URL | https://cyphernotes.vercel.app — launch gate closed |
| Production candidate | `dpl_7RzMDvFa3vK2LhcGKVe6vMQscsV4`, same application commit; see readiness report for final state |
| Hosting | Vercel Hobby confirmed by owner and API; Node 24, Functions Singapore |
| Deployment protection | Vercel Authentication, all except custom domains; no public custom domain added |
| Supabase | `qwfofzydcypusgylukdr`, existing Free project in Singapore |
| Database | Ten migrations; latest `20261108154646_production_security` |
| Edge Functions | `contact-intake` v7; `note-media` v8, ACTIVE (same reviewed bundle hashes) |

Both Production and Preview project variables are `false`. Historical immutable
private review deployments captured a preview-only `true` value behind Vercel
Authentication; they remain protected. Production stays `false`. Never remove preview protection or add
a public custom domain to it. This preview setting is not owner launch approval.
The Vercel REST API names the Preview target `staging`.

## Completed evidence and its limits

- Dependency audit: zero known npm advisories in the locked installed tree.
- ESLint, app/Edge TypeScript, production builds, SQL migrations/RLS/search/contact
  regressions, verification policy tests, auth/notes/browse/media/conversion tests
  and secret-pattern checks passed during this milestone.
- Isolated Chromium regression passed real Next Server Actions: login/logout,
  admin/contributor/peer authorization, all five authenticated routes, private
  inbox controls, search, responsive cards and no hydration/blocking-route errors.
- Contact retry regression rejects the first send, retains name/email/message,
  refreshes verification, then saves exactly one fixture message. No real
  credentials or production message contents are used by this fixture suite.
- Owner corrected Cloudflare/Supabase settings and passed a real protected-page
  submission and Admin Inbox receipt. Edge logs record POST200 on 8 November.
  A later aggregate query found an empty inbox; receipt is owner-confirmed, not
  an independent current-row content inspection. No message contents were read.
- Hosted invalid-token403 and anonymous direct contact-RPC401 checks now pass.
  The service-only writer removes the old direct anonymous CAPTCHA bypass.
- Both buckets remain private. Hosted anonymous private-table reads are denied or
  empty; original PDF public access is denied. A real WebP signed URL fetched
  successfully, had a 60-second TTL and failed after actual expiry.
- Viewer minute/day counters persist in PostgreSQL and were observed after an
  actual page-signing request. They are global/per-note, not per-person limits.
- Supabase security advisor has one known warning: leaked-password protection
  disabled. No RLS advisor finding remains. Do not claim every warning cleared.

Known-pattern scans cover source, Git index and current static client bundle.
No older project Git history existed in the supplied workspace; unseen history
is not certified. No service credential is put in Next.js or exported ZIPs.

## Environment variables

| Variable | Location | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel Production/Preview | Public project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Vercel Production/Preview | Public API key; RLS enforces access |
| `TURNSTILE_SITE_KEY` | Vercel Production/Preview | Public Cloudflare widget key |
| `CYPHERNOTES_PUBLIC_LAUNCH` | Vercel | Production=false; Preview=false |
| `TURNSTILE_SECRET_KEY` | Supabase Edge secrets only | Private Siteverify credential |
| `TURNSTILE_ALLOWED_HOSTNAMES` | Supabase Edge secrets | Exact comma-separated approved hostnames |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Built-in Supabase Edge environment | Privileged server runtime only |

Never paste secrets in chat, Git, docs or the browser. Never prefix a private
credential with NEXT_PUBLIC_. Vercel environment changes require a fresh build.
Supabase Edge secrets are separate and do not belong in Vercel.

## Auth, Storage and publishing

Owner confirmed Site URL `https://cyphernotes.vercel.app`, public email signup
disabled and redirect allowlist restricted to approved addresses. These are
dashboard-only owner confirmations, not an independent management-API read.
Staff passwords should be strong; operator-provision accounts and assign exact
Auth UUIDs in `staff_members`. Roles are never taken from editable user metadata.
The app verifies getUser plus current database membership on protected operations.

Original bucket `notes` allows PDFs up to 20 MiB; `note-pages` holds WebP pages up
to 1 MiB. Contributors read their own originals for conversion; public readers do
not. Page signing requires published status or authorized draft ownership/admin.
Admins publish the exact reviewed ready render. Keep all existing RLS restrictions.

## Contact incident and recovery

The confirmed failures were Cloudflare HTTP400 `invalid-input-secret` and a
malformed server allowed-host entry containing literal backslash-n/instruction
text. Both were corrected by the owner; live contact/inbox acceptance passed.
Details: reports/contact-incident.json. Managed mode can verify without a checkbox.

The verifier requires provider success, action=contact and an exact allowed
hostname. Tokens expire after five minutes and are single-use. UI readiness clears
on expiry/error/interaction timeout; failed actions refresh the widget and keep
entered fields. Invalid secret/provider outage fails closed with 503; a rejected
visitor token is 403. Restricted logs contain safe provider codes/public hostnames,
never tokens, secrets, names, email addresses or message contents.

For future credential rotation, use site/secret from the same Cloudflare widget.
Copy only comma-separated hostnames into the server allowlist, without scheme,
path, quotes or explanatory text. Add the same exact host in Cloudflare. Test a
real send, invalid token, repeated/expired token and inbox authorization afterward.
Do not bypass CAPTCHA or broaden hostname matching to make a test pass.

## Accessibility and performance

Local axe WCAG A/AA checks sampled seven public routes in both themes with zero
violations. Isolated Chromium checks covered narrow layout and hydration errors.
Latest local mobile Lighthouse samples: Home 97, Browse 97, About 97, Contact 93.
All four scored 100 accessibility and best practices. Earlier Contact
varied 82–94 across runs. All reports are retained. Current repeat measurements
are saved separately rather than replacing earlier samples.

These are local measurements, not a 90+ production guarantee or WCAG certification.
Final protected-target Lighthouse/accessibility checks with real Turnstile remain
pending. A bearer share-link request for remote browser access was rejected by
automatic approval review because anyone holding it could access the preview.
No workaround was used. Scoped owner approval or owner-supplied audit results
are needed to complete that protected-target review. Public launch is not a
prerequisite and must not be enabled to make auditing easier.

Baseline CSP permits Next inline hydration scripts/styles to preserve Cache
Components/PPR; it is not a strict nonce CSP. No production eval, object embeds
or framing allowed. React escapes user content. Buttons use a darker purple fill
for small white text contrast; the approved design and shared theme remain.

## Limits and resource plan

Free tiers reviewed 8 November 2026: Supabase 500 MB database, 1 GB Storage and 500,000
Edge invocations/month; inspected database about 12.3 MB. PDF conversion runs on
staff devices and uploads bypass Vercel request-body limits. Watch Storage and
cached/uncached egress as notes grow. No paid service or upgrade was selected.
Vercel Hobby is for personal/non-commercial use; this v1 remains free. Turnstile
Managed Free requires no paid domain or Cloudflare DNS migration.

Viewer budgets:60 manifest/240 page requests per minute globally, half per note,
5,000 reads/day. Contact accepts 3/email and 60 site-wide/hour after CAPTCHA. Database
counters survive deletion of messages. These bounds cannot guarantee monthly
quota compliance; rejected Edge requests still count. Monitor provider usage.

Signed page URLs remain reusable until expiry. Screenshots/network capture and
all copying cannot be prevented. Free backups/retention are limited: plan a
secure database export and separate Storage backup. No backup is created by ZIP.

Sources: https://supabase.com/pricing ; https://supabase.com/docs/guides/functions/pricing ;
https://developers.cloudflare.com/turnstile/plans/ ;
https://developers.cloudflare.com/turnstile/get-started/server-side-validation/ ;
https://vercel.com/docs/plans/hobby ; https://vercel.com/docs/deployment-protection ;
https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection .

## Remaining release sequence

1. Complete protected-target accessibility/mobile Lighthouse and manual keyboard
   acceptance. Record actual source commit, URLs and residual limitations.
2. Present the release evidence and ask the owner for explicit public-launch
   approval. Current contact-test acceptance is not launch approval.
3. Only after approval open the Production launch gate and configure intended
   public access. Environment changes require a build; do not imply promoting
   an old gated build changes its captured environment. Keep preview protected.
4. Verify public Home/Browse/reader/contact and staff login/logout/inbox isolation,
   headers, runtime errors and provider usage on the actual release.
5. Update final docs/ZIP, mark Milestone 9 complete and stop. No v2/v3 features.

If a release fails, close the production gate and redeploy or roll back to an
approved build. Web rollback does not reverse SQL/Edge changes. Never restore
an old anonymous contact writer or weaken RLS to recover availability.

## Reproducing checks

Use Node 24 and npm ci. README and OWNER-GUIDE list commands; DIAGNOSTICS explains
the isolated browser fixture runner. Optional Playwright 1.56.1/Chromium 141, axe 4.11
and Lighthouse 13 live outside production dependencies. scripts/audit-browser.mjs
starts a loopback-only production child and opens its gate only inside that child.
Run performance audits without a parallel build/dev job. Hosted audits never
save signed URLs/tokens. Source ZIP includes scripts, reports and docs; excludes
Git metadata, local env files, node_modules, Next output and private credentials.

## Authenticated audit attempt after share-link refusal

Owner declined bearer-link creation. The cloud browser has no existing Vercel
session and reaches its sign-in page. CLI is not installed, and credential/OIDC
availability checks found none. Connector URL-fetch tools use bearer share links
and were not called. No access boundary was broadened and no authentication
credentials were requested or read. See reports/protected-audit-access.json.

Production launch remains false. Preview environment was restored to false for
future builds at the owner request. Existing Vercel deployments capture their own
environment; the accepted immutable private preview retains its earlier testing
value and is still protected by Vercel Authentication. No deployment was made or
protection removed in this audit attempt. Future private testing requires a
reviewed environment setup; do not casually reopen the production gate.

Remaining hosted checks: mobile Lighthouse for Home/Browse/About/Contact, real
widget accessibility/keyboard behavior, both-theme contrast/layout and deployed
console/hydration review. Local/fixture scores do not substitute for these final
hosted acceptance checks. The owner may run them in their authenticated browser
and provide reports, without granting any additional access. A 90 score is a
performance acceptance target, not a security-control guarantee; accessibility
keyboard/form failures should be fixed before public launch.

## Final development handoff boundary

Owner explicitly authorized completion of development handoff while deferring
inaccessible optional hosted audits. Milestone 9 is Development Complete — Pending
Independent Security Review. The remaining release sequence describes a future
owner-approved public launch, not unfinished development deliverables. No public
launch is authorized. DEVELOPER-HANDOFF.md, TEST-REPORT.md and SECURITY-REVIEW.md
are the entry points; historical milestone acceptance sections remain history.

## Handoff verification update

Fresh final verification passed all 16 executable checks plus full isolated
Chromium regressions. Fresh local Lighthouse: Home 73, Browse 98, About 97, Contact 95;
all accessibility/best-practices 100. Dedicated sequential Home repeats 96/96;
the cause of the first sample slowdown is unproven and all evidence is retained.
See TEST-REPORT.md and reports/handoff-*.json. No claim of uniform 90+ hosted
performance or full WCAG conformance is made. The variable timing alone does not
justify changing the approved interface or disabling checks.
