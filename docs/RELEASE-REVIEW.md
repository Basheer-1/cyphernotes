# Milestone 9 release review

Status: Development Complete — Pending Independent Security Review. Public launch NOT approved.

## Accepted behavior

Owner passed the real protected Contact → Turnstile → database → Admin Inbox
flow after correcting the rotated secret and malformed hostname setting. Chromium
fixture regressions also verify preserved input and successful fresh-token retry.
No CAPTCHA, RLS or original-PDF restriction was relaxed.

## Deployment candidate

- Application commit: `95033cddc2a507e56b0f64b1627faec35bd94a4a`.
- Protected preview: https://cyphernotes-nr5k7vhmv-muhammadbasheer600-1622.vercel.app
- Production: https://cyphernotes.vercel.app — launch gate false.
- Production candidate: `dpl_7RzMDvFa3vK2LhcGKVe6vMQscsV4`, READY.
- Hosted SQL: ten migrations. Contact/media Edge Functions: v5/v5.
- Hosting: Hobby/Free; no paid products or v2/v3 work.

## Verification

Lint, app/Edge types, builds, SQL/RLS and relevant unit/browser regressions passed.
The latest dependency audit reports zero known vulnerabilities. Known-key scans
found no privileged credential in source/index/client output. Hosted private
Storage, anonymous denial, invalid-token/direct-RPC denial and actual signed-URL
expiry were rechecked after configuration correction.

Latest local mobile Lighthouse performance: Home 97, Browse 97, About 97, Contact 93;
all four accessibility/best-practices 100. Axe found zero A/AA violations across
seven routes in both themes. These are local measurements; final protected-target
performance and real-widget accessibility remain unverified. Manual screen-reader
review and full WCAG certification are not claimed.

## Remaining decisions and work

1. Authorize a narrowly scoped way to audit the protected preview, or provide
   owner-run Lighthouse/keyboard results. Earlier automatic approval review
   rejected creation of a bearer share link because anyone possessing it could
   access the preview. No bypass was used. A new link, if explicitly authorized,
   lasts 23 hours and must not be posted publicly.
2. Complete those checks and review residual limitations. Then ask separately
   for explicit public-launch approval. No current test approval grants launch.
3. Release only after approval, verify the actual public build, finalize files
   and stop Milestone 9.

## Known limitations

Supabase warns leaked-password protection is disabled; retained as the known Free
plan limitation (see PRODUCTION.md remediation link). CSP allows Next inline
hydration; it is not strict nonce CSP. Global/per-note budgets do not guarantee
monthly quotas or stop all denial of service. Screenshots and copying cannot be
fully prevented. Database/Storage backups are separate from the source ZIP.

The checkpoint ZIP includes full source, generated PDF.js assets, SQL, tests,
reports and owner/deployment/security documentation. It excludes dependencies,
Next output, Git metadata and local secrets. It is not a completed public release.

Owner-approved development handoff proceeds with the verification gaps documented,
without requesting a bearer link or public access. See DEVELOPER-HANDOFF.md and
TEST-REPORT.md. Independent audit and release approval are separate next steps.
