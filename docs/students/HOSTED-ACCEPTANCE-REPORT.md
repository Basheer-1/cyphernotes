> Current authorized release status: [FINAL-RELEASE-STATUS.md](FINAL-RELEASE-STATUS.md). Older approval/checkpoint text below is historical; production remains unchanged pending recoverable backup and secure setup.

# Pre-production hosted acceptance — current checkpoint

Date: 9 November 2026, Asia/Karachi. **Status: PARTIAL — production activation blocked pending the hosted prerequisites below.** No real roster import, production authorization-policy change, main merge, production email activation or public deployment was performed.

## Targets and preservation

Hosted application: protected staging deployment dpl_BQBbLYiMKRAcCoo6up12WVAb8bBy, source d2e77de4fd7597357e06c94eac2f243129cfdb33 (runtime implementation from b91b8e689e985e8b4e36e928adbecceed5ed49e9). Staging Supabase crnyufertisulscgvfle and Vercel prj_hueRMTqbvOMCjwMSbWRoftOs493O are independent of original production. Vercel Authentication remains enabled for all staging deployments. No bypass/share link was created and no protection was relaxed.

Read-only production checks still report main 3ae1ec027f81b14b107e786dee95e1b9d7ec0ac5, deployment dpl_DHFvMEEMtV6nNW56HFS5GCXkUqQ8 READY, original protection settings and the 12 prior migrations; both student migrations remain unapplied there. Original accounts, notes, files and contacts were not changed.

## Passed / actual hosted evidence

| Check | Result and evidence |
|---|---|
| Protected browser access | Used normal Vercel/GitHub/Google authentication with secure sign-in forms and owner device approval; reached the real hosted application. No credentials, cookies, bearer links or OTPs were extracted. |
| Student session | Requested a returning OTP for the synthetic LAB-OTP-0001 ID, owner entered it privately, real browser reached homepage and displayed the directory greeting Staging Test Student. Earlier first registration, logout and returning login were independently confirmed in DB (one identity, old grant revoked/new grant active). |
| Student → admin denial | Navigating /admin with the verified student session redirected to staff /login; no admin dashboard was displayed. |
| Student → staff upload denial | Navigating /staff/notes/new with that student session redirected to staff /login. |
| Theme | Real hosted Contact page switched dark → light → dark; computed background/color-scheme changed correctly. The approved design was preserved. |
| Application console | Captured logs contained no errors originating from the staging app during these checks. Third-party authentication-provider logs were separated, not misreported as application hydration failures. This is limited to visited pages. |
| Previous native SQL acceptance | Full self-registration assertion suite passed against actual staging PostgreSQL/Auth/Storage schemas inside a rollback transaction. Includes role/RLS, atomic binding, stale claims, suspension/recovery and import preservation; it is not a native GoTrue/Storage-byte pipeline or distributed-load test. |
| Previous anonymous hosted denial | Notes/catalogue/search/admin/claim RPC, student broker and media signer denied anonymous access; private directory path returned no data. Both Storage buckets are private. |
| Contact fails closed | Hosted page visibly says Contact verification is not configured yet and disables its fields/button. Valid-shaped direct intake without verification settings returns 503; no staging message exists. This is a protection pass, not a successful Contact acceptance. |

Staging inventory: zero staff memberships, zero notes, zero Storage objects, zero contact messages, one synthetic directory identity. No production personal data was copied. The student session used for this browser check remains available for the next controlled acceptance phase; it was not granted staff access or otherwise repurposed.

## Passed / local or fixture evidence — not hosted signoff

| Check | Result |
|---|---|
| ESLint, app/Edge TypeScript and production build | Passed; Cache Components and checks remain enabled. |
| Student unit suite | 9 passed. |
| Historical and final-policy SQL | Historical 12-migration baseline with RLS/search/Contact/production/attribution suites passed; final 14-migration student suite passed in PGlite, including two completion promises/one winner. Serialized-engine concurrency is not multi-connection load. |
| Existing unit suites | Auth 8, notes 5, browse 5, media 2, Contact 3, conversion 1, production protections 3 passed. Total with student suite: 36 unit tests. |
| Actual PDF.js fixture conversion | Two fixture pages rendered and produced bounded WebP with burned-in watermark; this does not demonstrate hosted upload/storage/publication. |
| Next HTTP/Server Actions | Anonymous/forged-cookie denials, staff/student fixture login/logout, admin recovery/status actions, draft ownership and no blocking-route log errors passed. |
| Browser fixture tests | Local Chromium with isolated upstream Auth/REST/mail/Turnstile fixtures passed login/logout, admin/contributor/peer boundaries, Contact retry/text preservation/Admin Inbox handling, metadata/search and hydration/blocking-route checks. |
| Mobile fixture layout | Home, Verify, Recover and Contact had no horizontal overflow at 320, 375 and 768 CSS px. Browse/search controls and relevance/tag results passed at 375 px; theme toggle passed. This is emulated local fixture coverage, not physical-device or hosted mobile evidence. |
| Secrets/dependencies/launch guard | Known-pattern source/bundle/index secret scan passed; npm audit reported zero vulnerabilities; default-closed launch regression passed. No guarantee against every possible secret or future advisory. |

The optional browser runner initially failed because it expected an anonymous homepage after logout. The test was corrected to assert the /verify redirect and then establish an authorized reader before card checks. Added narrow-width checks. No application behavior, RLS, CSS design or auth restriction was changed to make it pass. No unresolved automated failure remains in the completed scope.

## Blocked / Not Verified

| ID | Check | Concrete blocker / next action |
|---|---|---|
| B1 | Hosted PDF upload → WebP conversion → finalization → admin publication → student viewer | There are no staging staff accounts and no test note/files. Create dedicated confirmed Auth test accounts through Supabase Auth administration, keep passwords private, then provision admin/contributor memberships in staging only. No managed Auth tables/password records were manually fabricated and no temporary privileged endpoint was added. |
| B2 | Positive native staff permissions, contributor-own/peer-draft tests and staff login | Same test-account prerequisite. SQL and isolated browser fixtures pass, but that is not a substitute for native hosted staff sessions. The existing verified student must not be promoted to staff as a shortcut. |
| B3 | Successful hosted Contact, real Turnstile expiry/reuse and Admin Inbox | Independent staging widget/site key, Edge secret and exact hostname are absent. Configure a separate real widget; do not reuse production secret or disable verification. Official always-pass test keys alone do not establish real bot protection/replay acceptance. |
| B4 | Actual signed image URL issuance/expiry and original-PDF access with native student session | Requires B1 and actual hosted file bytes. TTL60/code/RLS tests passed, but no real hosted signed URL was issued or waited out. |
| B5 | Hosted mobile viewport/keyboard/screen-reader and Lighthouse mobile scores | Current cloud browser has a fixed desktop viewport; zoom shortcut did not change CSS viewport and was not counted as mobile testing. Local mobile fixture coverage passed. Actual hosted/device audit and complete WCAG AA/Lighthouse signoff remain unverified. |
| B6 | Native OTP expiry/replay, excessive attempts and multi-device expiry under every timing condition | First and returning real mail flows passed. Native timing/replay/abuse combinations and distributed lock contention were not fully exercised; fixture/SQL coverage is separately documented. |

B1–B4 are acceptance/release blockers, not confirmed security exploits. Do not approve activation on the strength of this partial report alone. Browser screenshot evidence was visually inspected; its attempted shared-file export did not synchronize, so no broken screenshot download link is included.

## Exact minimum setup to unblock

1. In staging Supabase Authentication → Users → Add user → Create user, create two dedicated synthetic password-login accounts, such as qa-admin@cyphernotes.invalid and qa-contributor@cyphernotes.invalid, with Auto Confirm enabled. Use unique generated passwords saved privately; do not invite/send mail to those reserved invalid domains and do not paste credentials into chat. The operator will assign only the matching staging roles after confirming the actual created Auth IDs. Enter passwords later only through the secure browser sign-in form.
2. Create an independent Cloudflare Turnstile Managed widget for the staging hostname(s). Prefer the stable staging Preview alias cyphernotes-student-staging-muhammadbasheer600-1622.vercel.app; explicitly authorize the current unique test hostname if using it as well. In staging Edge secrets enter TURNSTILE_SECRET_KEY and TURNSTILE_ALLOWED_HOSTNAMES; the latter must exactly match the host used for the test. Supply/configure only the public site key in the staging Preview TURNSTILE_SITE_KEY setting, then rebuild that protected Preview. Do not authorize all vercel.app tenants or touch the original widget.
3. Reuse the authenticated testing browser. Perform the synthetic PDF/roles/Contact acceptance, then the hosted mobile/accessibility check through an authorized suitable viewport/device method. Record actual results and cleanup only specifically identified disposable fixtures through supported APIs after sessions are revoked. Preserve the owner's verified synthetic student and original resources.

## Roster and release documents

The original CSV was revalidated: 4,945 source rows, physical row 1889 excluded, 4,944 valid unique normalized string IDs/names/field codes; zero email associations supplied. A 0600 metadata-only import payload is prepared privately outside Git and saved as a private user artifact. No hosted import ran. See IMPORT-REPORT.md for checksums, PRODUCTION-CHECKLIST.md for approval gates and exact fail-closed cutover order, and ROLLBACK.md for the non-destructive recovery plan.

Security advisor findings are retained: private default-deny tables without client policies and authenticated SECURITY DEFINER entry points are intentional and guarded, not silently suppressed. Leaked-password protection remains a WARN relevant to staff password accounts; review supported plan options without enabling paid services. Remediation references: https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy ; https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable ; https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection .

Identity assurance remains limited: a person knowing another student's unclaimed approved ID can claim it with a mailbox they control. This is the requested honest-use model, not proof of Student ID ownership. Production approval remains a separate owner decision after acceptance blockers are resolved and the exact release/risk is reviewed.
