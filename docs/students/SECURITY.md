# Student security architecture

## Trust boundaries

`Student ID form → Next Server Action → shared-secret student-auth Edge broker → service-only challenge RPC → registered mailbox OTP → verified Auth session → session-specific reader grant → HttpOnly SSR cookies`.

The browser never supplies the destination email or the greeting name. It receives only generic send status; the challenge UUID is stored in a five-minute HttpOnly, SameSiteStrict cookie. OTP verification returns Auth tokens only to the trusted Next server, which uses Supabase SSR `setSession` to set HttpOnly, SameSiteLax cookies (Secure in production). No session tokens are serialized into client component props/action success state or logs. The broker validates the actual bounded2KiB body and a hashed constant-time comparison of its private shared credential; CORS is not relied on for security. Next Server Actions provide same-origin CSRF enforcement.

All Auth clients are request scoped. `connection()` and Suspense contain SDK clock/session access. There is no public shared cache for user-specific content. The proxy refreshes cookies and rejects unauthorized educational routes before streaming. Route-group layout, individual data helpers, actions and media API enforce access again independently. Database RLS is the final direct-API boundary; the service-role media signer independently authorizes each request before signing or consuming reader budgets.

## Schema

Migration `20261109041920_student_access.sql` is additive for student state and changes existing educational read policies/grants:

- `private.approved_students`: string ID, approved display name, independently authorized unique canonical email, optional course metadata, active flag, operator approval reference and bound unique Auth user ID.
- `private.student_identities`: broker-verified student↔Auth-user identity; no client writes.
- `private.student_sessions`: per-Auth-session reader grant, seven-day absolute expiry and revocation time.
- `private.student_challenges`: random IDs, optional eligible student reference, registered-email snapshot, HMAC lookup key, issue time, bounded attempts and consumed flag. No OTP values stored.
- `private.student_limits`: durable fixed-hour counters; no raw unknown IDs, emails or IPs.

All five private tables enable RLS with no anon/authenticated direct privileges or policies. Only service-only import/provision/challenge RPCs expose narrowly bounded operations. Their EXECUTE privileges are explicitly revoked from PUBLIC, anon and authenticated and granted only to service_role. The migration fixes every definer search_path to empty. Trusted operators/DB owners remain privileged and must protect service keys.

`private.is_student()` takes no caller-supplied identity. It checks current auth.uid(), the JWT's verified session_id, the exact live `auth.sessions` row/not_after, unrevoked/unexpired reader grant, verified identity, active directory entry, operator-approved email association, bound Auth ID and current Auth email and non-banned Auth status. A forged user_metadata role/name cannot grant access. Directory suspension, email changes, expired grants and revoked Auth sessions deny access on subsequent requests. No JWT-only stale student role claim is trusted.

## Authorization matrix

| Capability | Anonymous/unverified Auth | Verified student | Contributor | Admin |
|---|---|---|---|---|
| About/Contact/Privacy/Disclaimer, verification/staff sign-in | Yes | Yes | Yes | Yes |
| Published notes, search and course listings | No | Yes | Yes | Yes |
| Published page signing | No | Yes | Yes | Yes |
| Direct original PDFs/render/storage reads | No | No | Existing own-file policy | Existing admin policy |
| Draft metadata/viewer | No | No | Own only | All |
| Upload/edit own draft | No | No | Yes | Yes |
| Publish/catalogue/Contact Inbox | No | No | No | Yes |
| Directory import/email binding/session grant creation | No | No | No | No ordinary client; trusted operator only |

Existing anonymous SELECT and browse RPC EXECUTE privileges are revoked, including note column-level grants. Educational SELECT policies now target authenticated sessions and require a current reader/staff predicate; normal Auth login alone is insufficient. Search remains SECURITY INVOKER and preserves weighted FTS/filter/ranking behavior under RLS. Private original PDFs, render publication binding, watermarks, lazy canvases and60second page URL expiry are preserved. Student access never grants original PDFs or direct Storage SELECT.

## Expiry/revocation

The seven-day grant is an application-enforced absolute session window, independent of long-lived refresh cookies. Auth rotates tokens normally; refresh cannot extend the reader grant. Sign out revokes the grant before Auth sign-out; Sign out all devices revokes all user grants. Admin suspension can deny access immediately. This does not erase notes or modify ownership. Already issued signed URLs remain bearer capabilities for up to60seconds; downloaded/rendered pixels and screenshots cannot be recalled.

## Residual risks

A known ID can be used to trigger bounded emails to its rightful owner; shared limits can be exhausted. Configure provider endpoint throttles and monitor quotas before real rollout. Async dispatch is not durable delivery. Email account compromise, mailbox sharing, directory authorization errors and operator/service-key compromise remain outside OTP's guarantees. Existing inline CSP and basic PDF malware-validation limitations still warrant independent review. Production/no-security-review certification is not claimed. No destructive live tests are authorized.
