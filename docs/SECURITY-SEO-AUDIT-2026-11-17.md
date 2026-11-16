# SMIUNotes Security and SEO Audit — 17 November 2026

Scope: university-scale Next.js/Supabase/Cloudflare R2 platform. Inspection is read-only; no student records, media or payment claims were altered.
Source baseline: `64c57346b81fe392c9ee9da4b333274292349416`. Work branch: `audit/security-seo-nov-2026`.

## Completed in this branch
- Sitemap includes `/updates` and published update slugs, never drafts.
- Updates archive and articles have consistent canonical/Open Graph metadata.
- Minimal WebSite/independent student organisation JSON-LD on the root layout.
- Full-history Git object credential pattern scanner; CI fetches full history.
- Read-only negative RPC regression test for three admin data-access functions.

## Database checks (development project only)
- All five Supabase storage buckets have `public=false` and size/MIME restrictions.
- All public application tables inspected had RLS enabled.
- 17 authenticated-callable SECURITY DEFINER functions: none have anonymous EXECUTE and all have a fixed search path. Eight admin-named functions reference explicit admin-role checks. This is structural inspection, **not** comprehensive proof against IDOR.
- Synthetic authenticated non-admin was denied the sampled admin read RPCs. SQL smoke test uses a rollback.
- An unprotected private table `private.contributor_phone_unlinks` has no direct anonymous/authenticated SELECT grants; review enabling RLS in a separate migration.
- Security Advisor retains intentionally deny-by-default private tables and definer warnings; each warning should be triaged rather than blindly silenced.

## Remaining verification before production promotion
1. Run GitHub CI (including historical secret scanner and fresh `npm audit`); assess findings privately. Patterns are not exhaustive and large binary blobs are skipped.
2. Run cross-owner tests with isolated real contributor/student accounts and direct PostgREST/R2 signed URL checks; verify draft, student-card, and support-receipt 403/404 denial. Never use live student data as fixtures.
3. Verify HTTP to HTTPS, strict public file 404s, security headers, live CORS, crawl/canonicals, mobile Lighthouse and broken links on reachable preview/production host.
4. Verify privilege guards for all 17 SECURITY DEFINER functions, admin event audit coverage, logging/alerts and leak prevention.
5. Confirm unused dependencies before removal. Never remove dependencies based only on name-search without build and regression tests.
6. Do not add malware scanning, enterprise SIEM, or broad paid SEO tools without demonstrated need.

## Release gate
No destructive migration, credential rotation, service configuration mutation, domain changes or production deploy was performed by this audit branch. Merge only after CI and runtime checks are satisfactory. Maintain secure backups and current student data.

## Confirmed CI and read-only audit results
- Git history: PASS, 1,094 blobs examined, zero pattern hits, zero oversized blobs excluded (recognisable-pattern scan, not proof that all secrets are impossible).
- Current npm advisory scan: PASS, 0 reported vulnerabilities. Current source/index secret scan passed.
- ESLint, app typecheck and Edge typecheck reached PASS after correcting inherited lint and Edge declaration issues.
- Direct anonymous RLS check: no Supabase Storage objects visible from any private bucket.
- Admin RPC negative smoke test: sampled account-denial functions returned permission errors for synthetic unprivileged identity.
- Main GitHub CI: **PASS** on commit `c50369e215f3deb1a3505831cdbdf3bafbdcfe4e` (GitHub Actions run `43961220230`). Legacy final-ui and contributor test fixtures were adjusted to use authorized synthetic users; application authorization triggers were not weakened. Lint, typechecks, database tests, other unit/security tests and production build all passed.
- No direct Cloudflare R2 signed-URL or browser performance verification from this environment. Vercel production is unchanged.

## Preview deployment
- Vercel preview: `dpl_FYhbKssmdkrndm8Nup3tmi9S2KpD` at `https://cyphernotes-jb63t7kbv-muhammadbasheer600-1622.vercel.app` — READY, build log contains no reported build errors.
- Preview is protected by Vercel Authentication; unauthenticated browser request was not sufficient to perform a real-user browser audit. Do not disable protection to test it.
- Production release **not yet completed**. R2 signed-URL, receipt/card API live authorization, mobile Lighthouse, and live URL/header checks still need authenticated testing where feasible.

## Live public-domain and media checks (16 November 2026 UTC)
- GitHub Actions run `43962426250`: **PASS** all 15 independent public HTTP checks of `https://smiunotes.com`. Home, Updates, sitemap and robots returned 200; CSP, HSTS, X-Frame-Options, nosniff and Referrer-Policy were configured; framework header was absent; probes for `/.env`, `/.env.local`, `/.git/config` and `/.vercel/project.json` were 404; unauthenticated synthetic student-card API request redirected (307). No real student ID or media accessed.
- GitHub Actions run `43962871409`: **PASS** full CI and hosted anonymous/storage/media script. Public note original PDF was not available through public Storage; public WebP signed page fetched with expected MIME, 60s TTL was checked, and a subsequent fetch after real expiry was denied. No signed URL was logged. The script also probed the five private bucket public routes with synthetic paths.
- These tests do **not** prove cross-account IDOR resistance for real authenticated users or mobile Core Web Vitals. Vercel preview is SSO protected, and no authenticated browser session was available to complete a full visual audit.
- No Supabase, R2, Vercel environment variable, or student record was changed by these tests.
