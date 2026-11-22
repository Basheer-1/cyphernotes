# SMIUNotes public-source security review — 22 November 2026

**Decision: HOLD website visibility change.** This is a scoped evidence report, **not** a penetration-test certificate or proof that all source history and provider configuration are safe.

## Scope and evidence

- Repository: `Basheer-1/cyphernotes`, default `main`, private during review. Companion `Basheer-1/smiunotes-app` was already public.
- Owner-provided local full-history credential-pattern scan: `PASS`, 1,389 blobs, zero oversized skips, zero detections. The scanner detects selected patterns, not every secret, private document, personal datum or arbitrary key format.
- Current source tree listing inspected for credential/export/media filenames. Selected historical tree snapshots were reviewed in the earlier preparation stage. This is **not** a byte-for-byte inspection of every historical object.
- Selected current security reports, student-identity guidance, R2/production notes, mobile push dispatch code, public SVG and synthetic student template were inspected. No clear production credentials or actual student roster exports were identified in that sampled set. Synthetic example addresses were found in staging guidance; not actual student emails.
- GitHub Actions website CI execution remains **blocked by account payment/spending limit**, shown by owner in GitHub's job annotation. Failures before runner provisioning are not code test failures or scans. Mobile history credential audit passed.
- Repository security-policy, license, contributor guidelines, Code of Conduct and .gitignore hardening are committed.

## Live Supabase verification

Project `qwfofzydcypusgylukdr` was queried with *metadata-only/read-only* security checks; no student records or secrets were fetched or modified.

| Check | Observed |
| --- | --- |
| Public-schema user tables | 13 |
| Public-schema tables missing RLS | 0 |
| Supabase Storage buckets | 5 |
| Storage buckets configured public | 0 |
| Public-schema RLS policies | 49 |
| Supabase Security Advisor | 32 informational `rls_enabled_no_policy`, 3 `anon_security_definer_function_executable` warnings, 23 `authenticated_security_definer_function_executable` warnings, 1 `auth_leaked_password_protection` warning |

**Interpretation matters:** No-policy warnings are mostly in private schema, where intentional deny-by-default is plausible; `public.update_cover_tickets` also has RLS without policies. All PRIVILEGED functions reported by the advisor require individual authorization analysis, not blind revoke. Two public callable mobile worker functions (`mobile_push_worker_claim`, `mobile_push_worker_complete`) delegate to private functions which first check a separately supplied worker secret; the server dispatch route checks `MOBILE_PUSH_DELIVERY_ENABLED`, a bearer token and Firebase service-account configuration. This is a constrained, intentional compatibility design but requires a dedicated adversarial review of token exposure/rotation, rate-limiting and permissions. The public `resolve_council_admin_login` function validates input and applies rate budgets, but is another externally callable security-definer surface and requires privacy/enumeration review. The 23 authenticated-executable functions require confirmation that role/owner checks exist within their bodies. **No live grants or schema objects were modified**, avoiding accidental outage or privilege regression.

Advisor references:
- https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable
- https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable
- https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy
- https://supabase.com/docs/guides/auth/password-security

## Third-party assets and ownership

- The current website bundles favicon PNGs, template SVGs and a custom `public/images/smiu-campus.svg` labelled SMIU-inspired; the mobile app bundles Inter/Space Grotesk with OFL notices. Bundled or externally contributed assets should be evaluated for authorship and permission. Presence in source control is **not** evidence of a redistributable license.
- The newly added MIT License applies to software the repository owner/contributors are allowed to license; do not assume it re-licenses SMIU trademarks, university marks, user-uploaded study notes, external illustrations, student data, or materials contributed without the necessary rights.
- Verify copyright ownership and consent with collaborators before the visibility switch. Retain separate third-party licenses and attribution.

## Release blockers and actions

1. **Owner GitHub billing**: resolve the Actions pre-run billing/spending-limit block or execute all necessary tests locally on an authenticated clean checkout, preserving console evidence. Avoid paid upgrades without reviewing costs.
2. **Privileged function review**: inspect all 3 anonymous and 23 authenticated SECURITY DEFINER warnings, test with least-privileged users and current deployment permissions, then only make minimal, migration-backed, regression-tested changes where exposure is unintended. Confirm that the push worker secret is not used as a public client secret. Enable/check leaked-password protection where supported.
3. **Provider checks**: verify Cloudflare R2 object/bucket ACLs, signed URLs, lifecycle policies, DNS/Turnstile settings, mobile Firebase public API restrictions, production backups and restore procedure through authorized provider control planes. Supabase Storage private-bucket status does **not** establish R2 bucket status.
4. **Current + historical privacy review**: check all reachable branches/tags and artifacts for student records, receipts, IDs, third-party files, internal reports and non-pattern credentials. Rotate any secrets that were exposed. Document explicit clearance.
5. **Main branch governance**: configure protection/rulesets for both repositories, required PR review and relevant CI, no force-push/delete and responsible security disclosures. Mobile public repository returned empty rulesets; GitHub integration cannot mutate protections or visibility. Private personal repo rulesets returned a GitHub account plan/visibility restriction.
6. **Application QA**: validate website and Android release using real approved smoke checks and a safe, low-privilege test identity. Check auth, RLS, private media, support, updates, notifications, community and cross-client contract.
7. **Final owner visibility action**: after signed-off gates, owner uses repository Settings > General > Danger Zone > Change repository visibility > Make public. There is no authorized visibility-mutation operation in the connected GitHub integration.

## Verified nonchanges

No app code, database policies, production credentials, Supabase data, R2 objects or hosting settings were modified by this review. Both repositories remain in their previously verified visibility states until independently confirmed otherwise.

## Follow-up connected-provider verification (22 November 2026)

- Vercel API: production project `cyphernotes`, Node 24, most recent inspected production deployment READY; custom domains include `smiunotes.com` and `www.smiunotes.com`. Preview authentication setting is `all_except_custom_domains` — this configuration must remain protected. This proves a deployment state, **not** a comprehensive live security test.
- GitHub API: website Actions history-audit and verification workflows continue failing; the owner-provided GitHub annotation shows account payment/spending-limit preventing runner startup. Mobile app's latest inspected history-audit and Flutter-check workflows passed.
- No Cloudflare R2 management connection is available in this audit session; private ACL/CORS/TTL/lifecycle and key-rotation certification remains open. Do not equate private Supabase Storage buckets with R2 isolation.
- Supabase authentication's leaked-password protection is a dashboard/provider setting; no authorized Auth-settings write action is available here. No change was made to that setting.
- GitHub integration does not provide repository visibility/ruleset mutation. No source repository was made public by the auditor.

**Release hold remains in force.** Do not assert that all security items were fixed on the basis of non-mutating inspection.

## Vendor plan clarification (verified 22 November 2026)

- Supabase documentation states **leaked-password protection is on Pro and above**; on the Free plan that particular advisor warning cannot simply be cleared in Auth settings. Do not upgrade or incur cost without owner approval. Alternative free controls include strong minimum password requirements, rate limiting, email verification, short-lived sessions and MFA where supported; these mitigate risks but do not constitute Have I Been Pwned leaked-password screening. See https://supabase.com/docs/guides/auth/password-security .
- GitHub rulesets are available for **public** repositories on GitHub Free, and for private repositories on paid qualifying plans. A private repository GitHub Free ruleset 403 is a plan limitation, not evidence of weak application code. Set protection promptly after public conversion if approved, and do not require a plan upgrade solely for public-source release. See https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets .

## Reusable live metadata audit (read-only)

Added [`scripts/audit-open-source-readonly.sql`](../scripts/audit-open-source-readonly.sql) and executed its summary query against the linked Supabase production project. Results: **13 public-schema tables / 0 missing RLS; 5 storage buckets / 0 public; 3 anon-executable security-definer functions / 0 unexpected relative to the existing allowlist**. This is a **regression baseline**, not a safety assertion that the three intentionally callable functions are free of vulnerabilities. The full SQL file also enumerates execute grants and public-table grants without retrieving user records.

Reviewed SQL definitions for the 23 authenticated-callable `SECURITY DEFINER` functions: their signatures/code references indicate user, staff or role-specific access checks or per-user filtering; however, structural inspection is insufficient to prove all flows safe from confused-deputy, ownership or privilege-escalation issues. Three anonymous-callable functions require dedicated abuse testing on disposable accounts. No privileges were changed.

Vercel environment-variable **metadata only** (no values fetched) shows the mobile Turnstile secret, FCM service-account material, mobile push dispatcher credential and student broker credential assigned protected/sensitive types in production. This confirms some deployment hygiene, not that every provider key is correctly scoped or unexposed historically.
