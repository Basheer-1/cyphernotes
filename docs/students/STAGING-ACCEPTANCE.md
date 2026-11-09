# Staging acceptance checkpoint — 9 November 2026, Asia/Karachi

Supersedes the initial deployment/SMTP setup blockers in STAGING-SETUP.md where explicitly updated below. Runtime source is still the self-registration implementation at b91b8e689e985e8b4e36e928adbecceed5ed49e9; deployed source commit includes documentation through e60e2b6f32f40c804327e3695ab0a61142a7ac3f. No production cutover is authorized.

## Hosted resources

- Supabase staging: `crnyufertisulscgvfle`, separate from original `qwfofzydcypusgylukdr`; all 14 schema migrations applied.
- Separate Vercel staging project: `prj_hueRMTqbvOMCjwMSbWRoftOs493O`, name `cyphernotes-student-staging`, Node 24. No production project variables/deployment/protection were edited.
- Latest protected Preview/staging deployment: `dpl_GMdnJ9NcgvMTGfEa7MizLeUzEPx5`, READY, API target `staging` (Vercel API term for this non-production target).
- URL: https://cyphernotes-student-staging-lj723qopn-muhammadbasheer600-1622.vercel.app
- Vercel Authentication is enabled for **all** deployments of this isolated project, including its default domains. An unauthenticated staging-host request redirected to Vercel login. No share/bypass link was generated. The initial deployment was labelled production within the newly created staging project, remains separately protected and was built with launch disabled; it is not the original website's production deployment.
- The application launch guard is enabled only in the isolated staging project's environment to allow authenticated staging acceptance. This is not a public launch: Vercel protection stays all. The original website's launch setting is unchanged. Student OTP remains disabled in Next pending broker setup.
- Staging-only public Supabase URL/publishable key are configured. No production secrets were reused. Edge functions `student-auth`, `note-media` and `contact-intake` are ACTIVE, version 1, from reviewed source and pinned import maps. Their independent authorization/verification remains intact; external JWT gateway checks are off as already specified by source config, not as an authorization bypass.

## Passed on actual hosted staging

| Check | Result |
|---|---|
| Full self-registration SQL assertion suite | `supabase/tests/student-self-registration.sql` executed against real hosted PostgreSQL/Auth/Storage schemas; no assertion failed; entire test transaction rolled back |
| Coverage of that SQL suite | Atomic first claim, no early binding, wrong identity, returning email immutability, duplicate email/staff/unknown refusal, stale claims, limits, suspended/reset/recovery states, admin/contributor/student/anon boundaries, directory-derived authorization and import preservation |
| Rollback confirmation | Only the one intended synthetic directory entry remains; verified associations, Auth users, reader grants, contact messages and Storage objects all zero |
| Dummy roster | `LAB-OTP-0001` / `Staging Test Student` / field `TEST`, unclaimed; no email association. No real roster import |
| Student broker without secret | Actual HTTP 401 Unauthorized; no mail/claim |
| Media without reader session | Actual HTTP 401 Verification required |
| Contact without staging verification secrets | Actual valid-shaped request returns HTTP 503 Contact unavailable; no message inserted |
| Public directory REST path | HTTP 404, no rows returned; private directory grants separately denied |
| Build | Protected staging deployment READY with Next.js 16/Node 24 |
| Original deployment preservation | Read-only check still reports original dpl_DHFvMEEMtV6nNW56HFS5GCXkUqQ8 READY with original protection configuration |

Native SQL tests use synthetic Auth rows inside a rollback transaction; they are NOT real GoTrue OTP delivery/session acceptance or multi-connection contention tests. No original users, accounts, PDFs, contacts or directory records were altered.

## Owner-reported email configuration

Owner completed Brevo verified-sender setup, created/replaced a staging SMTP key and entered it directly into staging Supabase. Owner reports saving custom SMTP, the token email template and six-digit/300-second OTP settings. No SMTP credentials or OTPs were requested, read or written into chat/source/logs. Actual delivery and saved private SMTP/provider configuration are still NOT VERIFIED.

## Remaining essential dashboard operations

The connected Supabase tools do not expose Auth config or Edge secret management. Public Auth settings returned `disable_signup=false`; turn **Allow new users to sign up** OFF in the staging project's Authentication → Sign In / Providers. Keep the Email provider enabled. The broker provisions pending Auth users privately and always sends with `shouldCreateUser:false`; public sign-up is unnecessary. Direct Auth sessions still cannot obtain educational access without a broker grant, but open native signup can consume email quota.

Create a new high-entropy broker secret (password manager or local `openssl rand -hex 32`, never paste the output into chat). It must be different from the SMTP key, production credentials and OTP codes. Save the same value in both:

1. Staging Supabase → Edge Functions → Secrets: `STUDENT_BROKER_KEY`; also `STUDENT_OTP_ENABLED=true` and `STUDENT_SELF_REGISTRATION_APPROVED=true`, for the isolated project only.
2. Staging Vercel project → Settings → Environment Variables: `STUDENT_BROKER_KEY`, server-only, Sensitive/Secret, Preview environment. Never `NEXT_PUBLIC_`. Do not modify the original Vercel project.

After private setup confirmation, enable the staging Preview's Next OTP flag and rebuild that protected Preview. Test the synthetic ID with the owner's authorized mailbox, entering OTP only on the website. Verify delivery, native expiry/replay, name greeting, returning login, logout/revocation and role boundaries. Real roster import, production migrations, production email sending and public deployment still need separate explicit owner approval after staging acceptance.

Contact is fail-closed until independent staging Turnstile secret/hostname configuration exists. No production widget secret was copied. Real Contact acceptance, PDF lifecycle under native student/staff sessions, multi-connection races, and visual/mobile/hydration/accessibility remain pending. Do not describe this deployment as fully accepted or production-ready yet.

## Follow-up: owner secret setup and OTP-enabled Preview rebuild

On 9 November 2026 the owner reported completing the private broker setup. Vercel metadata (decrypt=false) confirms STUDENT_BROKER_KEY exists as Sensitive for Preview; its value was not read or printed. The existing separate staging-project Production entry was also present and was not altered. Native Supabase public settings now confirm disable_signup=true and Email provider enabled. Private Edge secret values/template/SMTP settings remain owner-reported; matching secrets and actual delivery must be established through the live flow, not inferred from metadata.

Enabled STUDENT_OTP_ENABLED=true for the isolated Vercel Preview environment only, retaining all-deployment Vercel Authentication and production separation. Rebuild requested from d2e77de4fd7597357e06c94eac2f243129cfdb33, deployment dpl_BQBbLYiMKRAcCoo6up12WVAb8bBy, URL https://cyphernotes-student-staging-4zdg551wm-muhammadbasheer600-1622.vercel.app/verify . Check READY status before acceptance. The synthetic LAB-OTP-0001 entry remains unclaimed with no verified email. The owner must enter their own mailbox and verify the code privately on the protected website. Expected dummy greeting name is Staging Test Student. No real email delivery/session claim is yet recorded as passed.

## Live mailbox acceptance and returning login — owner tested

The owner reported successful first registration/OTP login and subsequently successful logout plus returning login with the email field blank, on the protected staging build. Read-only staging database verification independently confirmed account_status=active, verified email/timestamp and Auth binding present, exactly one student identity, two completed/consumed challenges and two reader grants: one revoked after logout and one active after returning login. No recipient address, OTP, Auth token or real student roster data was printed or copied into this report. The name remains the synthetic directory name, not an entered profile name.

Additional anonymous hosted requests passed: notes, subjects and departments returned HTTP 401; private-directory public path returned 404 without records; admin status RPC and privileged claim RPC returned 401; student broker without its shared secret returned 401; private page signer without a reader session returned 401. Anonymous full-text search RPC also returned HTTP 401. These are denial checks, not successful rendering of a hosted PDF or a claim of complete browser accessibility/performance acceptance.

This now establishes real delivery and first/returning session acceptance for the owner's tested mailbox. It does not prove native provider expiry/replay under every timing condition, multi-connection load, all-device expiry across physical devices, native staff PDF upload/render/publish/read, signed-page expiry on actual hosted file bytes, fresh Contact/Turnstile acceptance or mobile/screen-reader hydration/accessibility. Existing automated SQL/unit/conversion and policy coverage remains applicable; these remaining hosted/manual checks must not be labelled passed. The full 4,944-record import and all original production changes remain unperformed and separately approval-gated. The existing production website remains unchanged.
