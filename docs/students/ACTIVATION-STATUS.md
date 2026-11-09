# Activation checkpoint — 9 November 2026, Asia/Karachi

Runtime feature commit: `b91b8e689e985e8b4e36e928adbecceed5ed49e9` on `feature/student-email-otp`. This checkpoint does not activate the feature.

## Completed without production writes

- Inspected the current GitHub feature head, existing deployment/SMTP/security documentation, connected Supabase organisation/project inventory, production migration names, Vercel production deployment metadata and security advisors.
- Only the existing production Supabase project is available. Its organisation is Free. No isolated staging project exists; Docker/local Supabase is unavailable here. Creating a new cloud project requires the owner to select the organisation first, then checking the actual cost/availability. Do not create paid branches or fall back to production.
- Production still has its earlier 12 migrations; neither student migration is applied. Attribution/lecturer migrations have different hosted timestamps from source history; compare existing definitions and apply only genuinely pending student changes during an approved production cutover, rather than blindly replaying the whole baseline.
- Existing Vercel production deployment is READY; protected Preview configuration remains `all_except_custom_domains`. No deployment for the runtime feature commit was returned by the deployment query. No release or configuration was changed.
- Validated the original private CSV, excluded physical row 1889, and prepared a metadata-only RPC payload outside the repository. 4,944 records; unique normalized string IDs; valid names; field codes retained; no verified or registered email fields. Payload serialization round-trip passed. Local directory/file permissions are 0700/0600. No rows imported. Regenerate from the original private CSV if the transient working copy is unavailable; never commit/export the payload as a public artifact.
- Reran lint, application/Edge TypeScript, production build, student unit/final SQL tests, historical SQL security regressions, Auth/notes/browse/media/Contact/conversion/production regressions, actual local Next HTTP/Server Actions with isolated upstream fixtures, launch guard, secret scan and dependency audit. All passed; dependency audit reported zero vulnerabilities. This does not upgrade fixture coverage to real native Supabase/email/browser acceptance.

## External setup requiring owner involvement

1. **Organisation selection:** confirm the existing Supabase organisation, or identify another owned organisation, for a new `cyphernotes-student-staging` project. Check the quoted cost and free-project allowance before creation; no paid upgrade is authorized. Use a separate project, dummy roster and a synthetic test Student ID initially. Do not copy production users/secrets/files or bind a real directory identity during initial testing.
2. **Brevo ownership/verification:** create or sign into the Free account at https://onboarding.brevo.com/ and complete the account/email/phone verification requested there. In Settings → Senders, Domains, IPs → Senders, add a controlled From address/name and complete its verification. Authenticate a domain you own when available; never impersonate SMIU or change its DNS. Confirm transactional SMTP is activated; request Brevo review through its dashboard if pending. Do not upload the student CSV to Brevo as marketing contacts.
3. **Private settings entry:** no Brevo plugin was found, and the connected Supabase toolset has no SMTP/Auth-config or Edge-secret management operation. Dashboard authentication/secure settings entry is therefore needed. Do not paste SMTP/API keys, passwords or codes in chat. Once staging exists, enter a dedicated SMTP key directly into that project's Auth SMTP password field using the exact host/port/login shown by Brevo. See EMAIL.md for the template, six-digit/300-second settings and native throttles. Further dashboard assistance requires authorized access; it must never broaden Preview protection.

Brevo Free currently lists 300 emails/day; the application caps send requests at 200/day and 60/hour. At least 25 days are needed for 4,944 first sends with no retries. Free SMTP onboarding/approval, verified sender and deliverability are not yet confirmed. No account or paid plan was created.

## Next autonomous work after the blockers are resolved

Create the selected $0 staging project if available; inspect its empty schema; apply reviewed migrations there; deploy test Edge functions; configure only test credentials and protected test frontend; use a synthetic approved ID and the owner's authorized mailbox for the first real OTP. Verify first/returning login, greeting, suspension/recovery, actual expiry/replay, staff roles, private media, PDF lifecycle, Contact and mobile/accessibility. Run advisors on staging and repeat native multi-connection claim-conflict tests. Never call a mocked provider result real email delivery.

The full real roster remains prepared only. The owner must explicitly approve a destination and real-data import before any hosted import, even into staging. Prefer a minimal dummy directory for initial end-to-end tests.

## Production approval gate

No production migration, real roster import, production sending, gate activation or public deployment is authorized by this checkpoint. Ask for explicit approval after actual staging acceptance, identifying the exact code commit, production project, two pending student migrations, roster count/exclusion, SMTP plan, low-assurance identity model and rollback plan. Preserve existing verified bindings: the importer upserts directory metadata only and cannot set/clear email ownership. Keep current notes, Auth accounts, PDFs and deployment state intact.

Production read-only security advisor returned one WARN: leaked-password protection disabled, relevant to password-based staff accounts. No RLS advisory was returned. Review available plan support before any approved change; do not upgrade billing to remove a warning. Guidance: https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection .

Email OTP proves mailbox ownership only. Someone knowing another person's unclaimed Student ID can claim it; this accepted implementation limitation remains unchanged. Real SMTP/native Supabase end-to-end, visual/mobile accessibility and distributed concurrency remain NOT VERIFIED until staging acceptance.

References: [SMTP setup](EMAIL.md), [test scope](TEST-REPORT.md), [deployment/rollback](DEPLOYMENT.md), [CSV validation](IMPORT-REPORT.md), [recovery](ADMIN-RECOVERY.md).
