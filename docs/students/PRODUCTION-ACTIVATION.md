# CypherNotes student-only public beta — deployment report

**Status: LIVE — Development Complete, Pending Independent Security Review.**

9 November 2026, Asia/Karachi. Public website: https://cyphernotes.vercel.app . The owner authorized the production cutover, roster import and public launch. Extended UI/mobile acceptance is assigned to the owner after launch. No paid service or future-version feature was enabled.

## Exact release

- Application commit: `bdfe253c2a52b9d4b26492d766396ac9995f7c31`, merged by fast-forward from `feature/student-email-otp` into `main` without force.
- Tested and promoted production deployment: `dpl_DWt32uPJ8dMWcNct4Mh2FPCn11FH`, Vercel project `prj_wvB0XnUm1BThDbIBUDYNBjLH3RIQ`, Node 24, READY. Canonical production alias points to this build. Subsequent documentation commits do not change its runtime implementation.
- Supabase production: `qwfofzydcypusgylukdr`; three reviewed pending migrations applied: student_access, student_self_registration, student_contact_identity. Historical lecturer/attribution migrations were not replayed merely because timestamps differ.
- Functions ACTIVE: note-media v12, student-auth v1, contact-intake v11. Their existing gateway verify_jwt=false mode retains explicit application authentication: broker credential, live staff/student authorization, Turnstile and verified Auth/session checks. No RLS or private bucket protection was disabled.
- Production-only broker credential configured by the owner in Supabase and Vercel Sensitive Production scope. Values were not decrypted/read; successful native OTP flow verifies the working integration. SMTP persisted; six-digit code template/300-second expiry configured. Public native sign-up, anonymous Auth and manual linking remain disabled; email confirmation remains enabled. Staff password login retained.
- Public launch remains enabled as authorized. Automatic domain assignment was paused for private acceptance, then restored. Existing Deployment Protection (`all_except_custom_domains`) retained; unauthenticated requests to unique/branch deployment URLs still redirect to Vercel SSO. No new bypass/share link was created.

## Roster and preservation

The private import payload hash matched IMPORT-REPORT.md. One atomic import and assertions produced **4,944 unique approved Student IDs**, preserving string formatting, names and field codes and excluding invalid physical source row 1889. At import completion, **zero emails/Auth identities were pre-bound**. No real roster data was copied to staging, Git or public assets. The importer preserves verified ownership/status associations.

Before/after complete-row database hashes matched for original notes, Auth users and Storage objects. Original inventory: **7 notes, 2 accounts, 138 file objects**, both buckets private. Native owner registration subsequently added one student account/verified identity/live reader grant, so the checked total became **3 accounts, including the original 2**, with both staff memberships unchanged. This confirms record preservation; every object byte was not independently downloaded/checksummed.

The successful synthetic Contact test added **one** clearly labeled QA Release Check message; the original Inbox was empty. This retained test message is intentional. Transaction-only student Contact identity tests were rolled back, including counters.

The owner confirmed possession of a production database/private Storage backup. The agent did **not** independently inspect or restore-test it. Counts/hashes and source migrations are not substitutes for that backup. Follow ROLLBACK.md for compatible, fail-closed recovery; do not blindly restore over new claims or reopen anonymous signing.

## Passed

| Check | Actual evidence |
| --- | --- |
| Production build | Local production build and actual hosted build READY; Cache Components, ESLint and TypeScript remain enabled. |
| Code/security regressions | ESLint, app/Edge TypeScript, student/Contact/production unit suites, historical SQL baseline, final student SQL plus Contact identity/session/privilege/rate tests, Next HTTP/Server Action guards and known-pattern source/bundle/index secret scan passed on the release source. Earlier unchanged auth/notes/search/conversion suites are documented in the prior test report. |
| Native production email registration | Owner completed real approved-ID/personal-email OTP registration on the exact protected production build. Homepage displayed the approved directory name; DB confirmed one verified active identity and live reader grant. No code/password/token was requested in chat. |
| Existing admin | Actual existing production password sign-in reached the Administrator dashboard and Admin Contact Inbox. |
| Student role boundary | Native student `/admin` and `/staff/notes/new` redirect to staff login. Production live-role SQL assertions confirm student authorization true, staff/admin false. |
| Browsing/search | Actual student homepage showed existing notes; PostgreSQL full-text search for Tree Diagram returned the expected single published note. |
| Protected viewer | Existing five-page Tree Diagram note rendered two real 1131×1600 canvases; offscreen canvases stayed unrendered until approached. No download/print controls. The same signer has TTL60; actual hosted expiry was previously tested in staging. |
| Originals and direct APIs | Live student-role assertions deny original PDF metadata and direct Storage rows. Unsigned production media manifest request returned 401. Anonymous REST requests to notes/catalogue/files/renders/pages/contacts/staff denied with 401; anonymous educational/search/import grants revoked. |
| Verified Contact identity | New authenticated student UI shows category/subject/message with no name/email inputs. Production transaction invoked the service-only writer for the actual live student and asserted stored name/ID/email exactly matched the approved directory, then rolled everything back. |
| Contact/Turnstile/Inbox | On canonical production hostname, owner completed a real Cloudflare checkbox and submitted the synthetic public-support message. Native success confirmation, actual production record and Administrator Inbox delivery all verified. No bypass/test token or weakened hostname validation was used. This exercised the public support form with the current production Edge/DB backend. |
| Public entry after promotion | Anonymous `/` →307 `/verify`; `/verify` →200 with verification card and no navbar/footer; anonymous browse/search/note routes →307 `/verify`; unsigned page API →401. Private responses use no-store. |
| Anonymous staff pages | HTTP200 streamed shells contain Next login redirects and no draft form/admin controls; native role checks confirm denial. Streaming redirect status alone is not successful authorization. |
| Public support/privacy | Public Contact and Privacy return 200. About/Disclaimer/recovery remain public by design. |
| Deployment protection | Bare requests to both unique/branch deployment hosts redirect to Vercel SSO; canonical production hostname is accessible without Vercel login. |
| Runtime observation | No candidate application warning/error logs returned for the checked release window. Limited-window evidence, not a monitoring guarantee. |

## Failed

No unresolved release-critical application failure was reproduced in the completed scope. An initial migration confirmation expired without executing; refreshed confirmation succeeded. An early admin credential submission did not establish a session; the fresh fully loaded form succeeded. The optional local Chromium rerun crashed before startup (SIGSEGV); this is an environment failure, not a passing UI run or a demonstrated application failure.

## Not Verified / owner post-launch review

- Full native **authenticated-student Contact submission** chain on the canonical hostname: its UI, live DB identity writer, role boundaries and public Turnstile/intake/Inbox were checked separately. Do not treat the split evidence as a completed student-form browser submission.
- Production returning login/logout/revocation and every OTP expiry/replay timing condition were not repeated after the successful first registration. Existing local/SQL/staging evidence remains separately scoped.
- Every original PDF/page byte, production URL rejection at the exact 60-second boundary and all seven note viewers were not exhaustively retested. Existing files were not overwritten.
- Physical mobile, complete WCAG AA/screen-reader audit and Lighthouse scores are deferred to the owner. No 90+ score is claimed. The latest optional browser runner could not start; prior emulated checks remain historical evidence.
- Independent penetration testing, backup restoration rehearsal, provider deliverability/load/quota exhaustion and exhaustive repository-history secret detection remain independent-review work. No destructive production testing is authorized.

## Known limitations and operation

Email OTP proves mailbox control, **not Student ID ownership**. Someone knowing another person's unclaimed approved ID can claim it; independent admin dispute/recovery review remains necessary. Free SMTP and persistent app/provider limits constrain onboarding (app cap 200 send requests/day, at least 25 days for 4,944 first sends without retries). Existing staff leaked-password protection WARN remains (paid-plan feature not enabled). Private default-deny-table INFO and guarded authenticated SECURITY DEFINER RPC WARN findings are intentional, reviewed and not suppressed.

Production URL and protected test hostname have separate cookie scopes. A student registered during protected acceptance must use returning OTP login on the public URL; their identity binding persists. Do not copy cookies/tokens between hosts. Use `/login` for staff and `/recover` for account disputes. See EMAIL.md, ADMIN-RECOVERY.md, SECURITY.md and ROLLBACK.md. Older “not authorized/not imported” documents are historical preparation checkpoints; this report records actual execution.
