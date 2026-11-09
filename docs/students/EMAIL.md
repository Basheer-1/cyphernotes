# OTP and email setup — approval gate

## Provider prerequisites

Official sources reviewed on9November2026:

- https://supabase.com/docs/guides/auth/auth-smtp — default sender only sends to project team members and permits2emails/hour. It is a development sender, not sufficient for a university rollout.
- https://supabase.com/docs/guides/auth/auth-email-passwordless — use `signInWithOtp` with `shouldCreateUser:false` and `verifyOtp` type `email`; email template must include `{{ .Token }}` for code entry.
- https://supabase.com/changelog/46599-changes-to-email-template-customisation-on-free-tier — new Free projects using default SMTP cannot customize Auth templates; custom SMTP removes that template restriction without requiring a Supabase plan upgrade.

No provider credentials or verified-email roster were supplied. Real deliverability, DNS/sender verification, spam placement, recipient restrictions and available free daily/monthly quotas are **Not Verified**. Choose an authorized existing university SMTP service or separately approve a free provider setup; never enable billing automatically. Verify whether the selected service requires a domain/payment method. Do not assume a student population of4,945 fits any provider's free daily quota.

## Required test-project settings

Keep public Auth sign-up disabled. Provision approved accounts through the trusted operator workflow. Configure custom SMTP in Supabase Auth directly, with secret credentials held by the provider. Change the Magic Link email template to display the one-time code `{{ .Token }}`; do not use a URL that leaks tokens to the application, logs or analytics. Configure **six-digit codes** and **300-second expiry**, and at least a60second resend interval. Confirm those exact settings in the current provider/dashboard before activation. The broker independently limits a challenge to5minutes even if provider TTL is longer.

Retain the existing staff password login. Do not reset staff passwords, enroll students as staff or enable anonymous Auth users. Approve precise test Site URL/redirect origins; do not add wildcards or public bypass links. Code-entry OTP does not require a new public redirect endpoint. Disable email link tracking if a provider enables it. Test code delivery/expiry/replay with dummy accounts in the isolated environment.

## Environment variables (names only)

| Location | Name | Purpose |
|---|---|---|
| Existing Next app | NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Test public API configuration; keep existing supported config names |
| Next server | STUDENT_BROKER_KEY | Random server-only shared credential, at least32characters; never NEXT_PUBLIC_ |
| Next server | STUDENT_OTP_ENABLED | Off unless explicitly approved and test setup ready |
| Student Edge secrets | STUDENT_BROKER_KEY | Same scoped credential as test Next server |
| Student Edge secrets | STUDENT_OTP_ENABLED | Explicit send/verify gate; default off |
| Student Edge secrets | STUDENT_EMAIL_ASSOCIATIONS_APPROVED | Explicit independent authorization gate; default off |
| Supabase-managed Edge environment | SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY | Managed project clients; privileged key stays in Edge/operator environment |
| Operator workstation only | SUPABASE_SERVICE_ROLE_KEY | Import/provisioning; never Vercel NEXT_PUBLIC or a browser |

Check existing `.env.example` for the app's actual public-key variable spelling. Do not copy production credentials into a test environment. Missing gates/secret return a common unavailable message; no email is sent.

## Limits and delivery behavior

Persistent PostgreSQL budgets serialize operations: at most4send/lookup requests per normalized ID hash per hour,60site-wide per hour,60second resend cooldown,6verification attempts per challenge,20per ID hash per hour and600site-wide verification attempts per hour. They are database-clock fixed windows, not browser timers. Invalid eligible-format IDs consume budgets too. The global cap bounds unknown-ID storage growth. HMAC lookup keys avoid storing a raw unknown ID in counters. Local UI cooldown is convenience, not enforcement.

Supabase Auth additionally enforces provider/token limits and single-use codes. Configure its direct `/otp` and `/verify` endpoint rate limits too: the public Auth API cannot be assumed to be hidden behind the Next broker. Native Auth requests alone never produce our reader grant, but can consume email/provider quota; provider-level abuse mitigation remains necessary. Do not weaken limits to make a bulk test pass. Application caps must be reviewed against actual provider quotas before launch; shared limits can temporarily deny legitimate users during abuse.

Mail is dispatched through an Edge background task so provider delivery timing/error detail is not returned as eligibility information. The task is not a durable retry queue: failed delivery requires a new request after cooldown. No tokens, emails or provider response bodies are logged by this code. Monitor redacted provider metrics privately. Generic responses and asynchronous sending reduce enumeration signals; they do not promise mathematically identical network timing.
