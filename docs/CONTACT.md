# Contact form, Turnstile and private Admin Inbox

Status: current v1 implementation; Milestone 9 Development Complete — Pending
Independent Security Review. Public launch is disabled. For handoff status and
evidence see DEVELOPER-HANDOFF.md and TEST-REPORT.md.

## Request path

1. `/contact` generates request-scoped form age/site-key configuration after
   `connection()` beneath Suspense. The widget loads when the visitor focuses
   the form. Managed mode can verify without showing a checkbox.
2. Controlled name/email/topic/message fields survive rejected submissions.
   The current Turnstile token is held in widget state and submitted as a hidden
   field. Send is disabled until verification succeeds. Expiry/error/timeout
   clears readiness; every failed Server Action refreshes verification.
3. The Server Action validates bounded fields, honeypot and form age, then calls
   the public `contact-intake` Edge endpoint with the publishable API key.
4. Edge validates the actual streamed body (24 KiB), inputs and age again. It
   sends the token once to Cloudflare Siteverify with its Edge-only secret.
   Success requires the expected `contact` action and exact allowed hostname.
   Tokens are single-use and expire after five minutes. No test-header bypass.
5. Only after verification, the built-in service-role client invokes the database
   writer. Migration `20261108154646_production_security` revokes direct contact
   RPC execution from anon/authenticated. The writer independently validates and
   serializes durable email/site limits before insertion.
6. The visitor receives a generic result, never a private message ID or inbox
   data. Admins review `/admin/messages`; every read/mutation authorizes current
   membership and RLS. Contributors and anonymous users cannot access the inbox.

## Validation and limits

Name 1–80 characters, email up to 254, message 10–4,000, fixed topic allowlist and
control-character rejection. Honeypot traps return ordinary success without
storing anything. Form age 3 seconds–24 hours is a heuristic, not a security proof.
Persistent limits: 3 accepted messages per normalized email per UTC clock hour,
60 site-wide/hour. Advisory locks serialize increments and insertion; deleting
messages does not reset limits. Counters hash email; hashes are not anonymous.
No raw IP-based identification is implemented.

## Deployment configuration

`TURNSTILE_SITE_KEY` is public and belongs in Vercel; `TURNSTILE_SECRET_KEY` and
`TURNSTILE_ALLOWED_HOSTNAMES` belong only in Supabase Edge secrets. Site and secret
must come from the same widget. Host entries are exact comma-separated hostnames,
without schemes/paths/quotes/instructions. A changed Vercel variable needs a build.
Supabase secrets may increment function version without changing its bundle hash.

Missing config/provider outage/invalid secret fails closed. Invalid secret is 503;
rejected visitor token 403. Restricted logs retain documented provider codes and
public hostnames, never token/secret/message/name/email. Body overflow 413, invalid
fields 400, unsupported methods 405. A valid request may hit durable sending limits.

## Incident resolved

The live test initially failed because Cloudflare rejected the secret and the
allowed-host list contained copied instruction text. Safe diagnostics identified
`invalid-input-secret`; the owner corrected both values and passed real submission
and Admin Inbox receipt. Reports/contact-incident.json preserves the evidence.
No CAPTCHA, RLS or hostname restriction was disabled to make it work.

## Inbox, privacy and maintenance

Read/unread, unread filter, paging and confirmed permanent deletion are admin-only.
Submitted identity/body fields cannot be edited by ordinary authenticated users.
There are no attachments, automatic email notifications/replies or retention job.
Admins should remove handled messages in accordance with the Privacy notice.
The optional public contact email is unset; never substitute the owner's private
login email without separate authorization. Contact works without SMTP.

## Verification

`npm run test:contact`, `npm run test:production`, `npm run test:security` and the
isolated Chromium runner cover validation, SQL limits/isolation and failed-send
input preservation followed by a fresh-token retry. `node scripts/audit-hosted-contact.mjs`
checks invalid-token rejection and direct anonymous RPC denial without writing a
message. Hosted valid CAPTCHA/Inbox acceptance is owner-confirmed. Malicious
traffic, provider outages at scale, real screen readers and independent penetration
testing remain reviewer tasks; do not treat mocked provider tests as certification.
