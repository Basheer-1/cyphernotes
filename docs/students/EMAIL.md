# Email provider recommendation and setup — not activated

Recommend **Brevo Free for a staged beta**: official documentation reviewed9November2026 lists300daily sends and transactional SMTP. Resend Free is an alternative at100daily/3,000monthly emails. Neither supports rapid first-time registration of4,944students at no cost. The application adds a conservative200send-requests/day and60/hour site cap; even with no retries, onboarding takes at least25days at that cap. For a faster university-wide launch, obtain authorized existing university SMTP or explicitly approve an appropriate higher-capacity plan/budget. No paid service, provider signup or billing upgrade was made.

Sources:
- https://help.brevo.com/hc/en-us/articles/208589409-About-Brevo-s-pricing-plans
- https://resend.com/pricing
- https://supabase.com/docs/guides/auth/auth-smtp
- https://supabase.com/docs/guides/auth/auth-email-passwordless

Supabase's default sender (team-only,2emails/hour) remains unsuitable. Free-tier template restrictions require custom SMTP for a new project to send code-entry templates. No provider account, authorized sender/domain or SMTP credentials were available, and production changes/email sending are forbidden pending approval; actual delivery configuration could not safely be completed. The configuration/template below is ready for the authorized test-project setup.

## Brevo test setup

1. Obtain an approved free Brevo account with transactional sending enabled. Do not select paid plans/add-ons/automatic overage. Verify the sender; authenticate a domain you control with the exact DNS records Brevo supplies. Do not use an SMIU domain or impersonate the university without permission. Student recipients may use Gmail or other personal addresses.
2. In the isolated Supabase project's Auth → custom SMTP, enter the SMTP server/port, SMTP login and a dedicated SMTP key shown in Brevo's SMTP settings. The login is provider-assigned; the password is the **SMTP key**, not an API key or account password. TLS/STARTTLS must remain enabled. Obtain exact current values from the provider dashboard; never place secrets in this repository or logs.
3. Set the verified From address/name. Copy `templates/student-otp-email.html` into the Magic Link template. Keep public sign-up disabled: the trusted broker lazily creates pending Auth users and uses `shouldCreateUser:false` for mail. Auth provisioning sends no invite/password and does not bind a Student ID.
4. Configure six-digit OTPs,300second provider expiry, at least60second resend interval, and direct Auth endpoint throttles. Disable provider link tracking for Auth messages. Preserve staff password login and existing approved redirect URLs.
5. Privately configure a random server-only STUDENT_BROKER_KEY (32+characters) in test Next and Edge; use test Supabase public config, never production secrets. Keep STUDENT_OTP_ENABLED=false until the sender/identity-model review is complete. Edge additionally requires STUDENT_SELF_REGISTRATION_APPROVED=true, acknowledging the explicitly low-assurance ID-claim model; this replaces the old pre-associated-email approval flag. No values are supplied in source.
6. After test-only approval, enable the Next/Edge OTP flag and the Edge self-registration flag. Test real delivery/expiry/replay, spam placement and native Supabase session binding on dummy accounts. Do not enable production by following this guide without separate approval.

The Next broker credential is never NEXT_PUBLIC_. SUPABASE_SERVICE_ROLE_KEY stays in the Supabase-managed Edge/operator environment; the browser receives only HttpOnly session cookies. Public variables remain NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.

## Abuse and capacity limits

Per normalized ID:4send/lookup requests per clock hour,60second cooldown. Per selected destination email:4/hour. Site:60/hour and200/day. Verification:6attempts/challenge,20/ID-hour and600site-hour. Challenges expire after5minutes; native provider OTPs are single-use. Unknown IDs consume limits and receive the same public shape/status. Public recovery:20requests/hour site-wide,2/ID-hour,3/contact-email-hour. Database counters/locks enforce this across instances; UI countdowns are not security controls.

SMTP/provider quotas can also be consumed through Supabase's public native Auth endpoints. Configure those provider limits independently; a direct Auth session alone never grants reader access. Shared limits can be exhausted and deny legitimate requests. Mail dispatch is best-effort background work, not a durable queue. Pending Auth users may remain after delivery failures; cap/monitor their growth and review orphan cleanup manually without deleting staff/bound users. Logs emit only a static failure event and numeric status, never tokens, addresses or provider bodies. No delivery guarantee or infinite free capacity is claimed.
