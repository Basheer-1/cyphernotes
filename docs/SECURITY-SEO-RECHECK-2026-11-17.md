# SMIUNotes live security & SEO audit — 2026-11-17

## Scope
Read-only evaluation of live https://smiunotes.com plus connected GitHub and two Supabase projects. No production data, migrations, privileges, secrets, or R2 objects were mutated.

## SEO and live HTTP
Deep read-only GitHub Actions [run 44016841085](https://github.com/Basheer-1/cyphernotes/actions/runs/44016841085): **79/79 checks passed**.

- 14 public routes return 200, have canonical links to smiunotes.com and no unintentional noindex.
- /browse?q=programming is noindex.
- /admin, /staff, /profile, /verify, /recover, /notifications, /login respond with noindex, despite some returning HTTP 200 in an unauthenticated request. That **does not** prove the protected page's contents were accessible.
- Sitemap 23 URLs: 14 static, 7 note pages, 2 Updates articles. Unique, canonical-hosted, no protected paths. Sampled 4 notes + both Updates article endpoints all 200 with correct canonical URLs.
- robots.txt is present with protected route exclusions and sitemap declaration.
- HTTP headers checked: CSP with frame-ancestors 'none' and object-src 'none', nosniff, DENY frames, strict referrer policy, HSTS, no X-Powered-By.
- /.env, /.env.local, /.git/config, /.vercel/project.json return 404.

## Supabase Advisor and database privilege review
Supabase project `qwfofzydcypusgylukdr` (named CypherNotes Development in account; previous hosted note-media audits target this project):
- Security Advisor: 27 info-level "RLS enabled but no policy" notices (primarily tables in `private`, plus `public.update_cover_tickets`). They are not necessarily vulnerabilities: inspected restricted private tables have RLS enabled and no SELECT privilege for anon/authenticated. The public tickets table likewise has RLS on, neither role has SELECT and no policy.
- Advisor warns about **17 authenticated-executable SECURITY DEFINER functions**. SQL inspection found administration functions beginning with `private.is_admin()` checks; the other members include caller-scoped profile, notifications, session revocation, push subscriptions, and a deliberately accessible public push key. This is an *attack-surface warning*, not proof of a bypass. Full exploitation checks across multiple authenticated owners were not performed in this audit.
- One warning: leaked password protection disabled; assess relevance to OTP-only authentication and any remaining password-auth users.
Supabase project `crnyufertisulscgvfle` (student staging): Advisor reports **22** authenticated-executable SECURITY DEFINER functions, **28** RLS-no-policy INFO, and one leaked-password-protection warning; staging may not be at identical migration state.
- Existing synthetic negative authorization tests and earlier hosted anonymous-media/60-second signed URL expiry tests passed on previous audit; no private data probes were repeated during this live SEO test.
- Official guidance for [RLS no policy](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy), [SECURITY DEFINER grants](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable), [leaked password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

## Remaining security acceptance scope
- Authenticated cross-user IDOR tests with isolated identities for support receipt/card URL and storage owner access have not been independently executed here; user reports manually testing primary flows.
- Confirm password sign-in is disabled end-to-end at the Auth provider if password auth is not needed. Do not revoke RPC EXECUTE grants without redesigning staff-app calls and migration tests.
- Monitor the weekly existing public HTTP smoke workflow. Keeping this deeper test available allows manual repeat when changes ship.
- No confirmed critical production vulnerability or SEO canonical/indexing regression found. This is limited assurance, not proof of zero vulnerabilities.
