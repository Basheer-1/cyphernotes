# Milestone 4 — staff authentication

## Implemented routes

| Route | Access and behavior |
| --- | --- |
| `/login` | Email/password form for approved staff. Existing staff redirect to their workspace. |
| `/staff` | Server-verified administrator or contributor. No membership means redirect to login. |
| `/admin` | Server-verified administrator. Contributors redirect to `/staff`. |

The new pages reuse the existing glass panel, typography, semantic colors and
light/dark theme. Existing home, navigation, footer and design tokens are unchanged.
The dashboards are access-controlled foundations; publishing, uploads, catalogue
management and a public PDF viewer have not been implemented yet.

## Architecture and trust boundary

- `src/lib/supabase/config.ts`: validates public project configuration and rejects
  anything other than a modern publishable key. No secret/service-role key is used.
- `src/lib/supabase/server.ts`: per-request server-only Supabase client. Auth cookies
  are HttpOnly, SameSite=Lax and Secure in production. There is no browser Supabase
  client in this milestone, so JavaScript does not need to read session cookies.
- `src/proxy.ts`: refreshes sessions for login/staff/admin routes and copies updated
  cookies and SDK cache headers to the response. Auth route responses are private,
  no-store. Public browsing does not require an Auth request.
- `src/lib/auth/resolve-staff.ts`: verifies identity with Auth `getUser()`, then
  queries the current `staff_members` row under that user's RLS permissions.
  User-editable metadata never determines access. Missing or unreadable membership
  denies access. Each protected page performs its own authorization; proxy alone
  is not an access control boundary. Future server mutations must also authorize.
- `src/app/login/actions.ts`: Next.js Server Actions perform sign-in/sign-out.
  Login input is validated server-side; passwords are not trimmed or logged.
  Provider/account errors use one generic message. Auth users without staff
  membership are signed out locally and denied access. Destinations are fixed
  internal paths, with no user-supplied redirect URLs.
- Server Action origin validation remains at Next.js defaults. Login uses
  Supabase's hosted Auth rate limits; no unreliable in-memory serverless limiter
  was added. Configure project-specific limits/attack protection before release.

Role revocation is checked from the database on subsequent protected requests.
Already rendered content is not remotely erased; previously issued signed URLs
would persist until expiry. There are no signed URLs in this milestone. Sign-out
uses local scope (the current browser session), not every device.

## Configuration

`.env.example` contains only the public development-project URL and publishable
key, plus empty future Turnstile placeholders. A publishable key is designed for
public clients; database permissions and RLS enforce access. No secret API keys,
passwords or session tokens are included in source or the archive.

The working project is configured through ignored `.env.local`. For a fresh
extracted copy, copy `.env.example` to `.env.local` before running the app. In
Vercel, configure the two NEXT_PUBLIC_SUPABASE variables in project settings.
Use the intended project's public values when moving beyond development.
The home preview still builds without configuration; the login form then shows
an unavailable message and protected routes redirect to login.

## Provisioning and remaining acceptance work

Public signup is disabled in the hosted development project. Visitors need no
accounts. The Supabase organization/dashboard account is separate from an Auth
user inside this project: being project owner does not automatically grant app
admin access.

At implementation time, hosted Auth and staff tables both have zero users.
No invitation emails have been sent and no real staff identities were guessed.
Obtain the first administrator's intended email and an explicit invitation
instruction before sending an invitation. Provision the verified Auth identity,
then insert its UUID and `admin` role into `staff_members` as a trusted operator.
Contributors receive the `contributor` role through the same controlled process.
No browser-facing endpoint can assign roles.

The current app supports password sign-in, not invite-token callback handling or
self-service password reset. For this milestone, an administrator can provision a
confirmed user with a securely chosen password through Supabase's dashboard.
The user must enter and submit their new password themselves; never collect it
through chat or put it in SQL/source. An invitation link alone is not a complete
onboarding flow in this implementation. Invite acceptance/recovery routes require
separate implementation before adopting email invitation onboarding.

Pending real-account acceptance checks: administrator login → `/admin`,
contributor login → `/staff`, contributor denied `/admin`, password errors,
session refresh/reload, logout, revoked membership, real staff-session Storage
HTTP transfers, and visual/mobile/keyboard verification. These are not claimed
as completed by mocked authorization or anonymous HTTP tests.

## Checks completed

- ESLint and TypeScript passed.
- Optimized Next.js 16.4.5 production build passed with Cache Components enabled.
- Seven auth tests passed: invalid/anonymous user, forged user metadata, missing or
  unreadable membership, current database roles, malformed/oversize credentials,
  password whitespace preservation, and privileged-key configuration rejection.
- Existing embedded PostgreSQL migration/RLS suite passed.
- Production HTTP smoke tests passed: anonymous and forged-cookie requests to
  `/staff` and `/admin` redirect to login, protected content is absent, private
  cache headers are present, and `/login` renders its form without privileged keys.
- Full dependency audit reports zero vulnerabilities. A nested development-only
  minimatch vulnerability was fixed using a scoped override to 11.0.5 under
  typescript-estree; ESLint was rerun successfully. No framework downgrade.

Run locally:

```bash
npm ci
npm run lint
npm run typecheck
npm run test:auth
npm run test:security
npm run build
npm run test:auth:http
npm audit --omit=dev --audit-level=high
```

The HTTP test starts its own local production server on port 3190 and shuts it
down afterward. Build first. It does not create users, send emails or upload files.

Reference: https://supabase.com/docs/guides/auth/server-side/creating-a-client

## First administrator provisioned

The user created and confirmed the Auth account for
`muhammadbasheer600@gmail.com` directly in the Supabase dashboard and set their
password themselves. The verified account was granted the `admin` membership.
A subsequent database query confirmed email confirmation and the admin role.
No password was read, stored in source, or included in this archive.

Real password login, browser cookie refresh and sign-out remain unverified. Test
these in the running CypherNotes app at `/login` using the password chosen during
account creation. The Supabase dashboard login and app login are separate.

## Milestone 5 update

The user reported administrator sign-in, sign-out and final access checks passed.
Milestone 5 extends workspace shells with catalogue CRUD and private drafts; see
NOTES.md for current routes, direct signed-upload design and remaining checks.
The HttpOnly session design remains in place. Fresh local installs now prepare
public environment defaults without overwriting existing configuration.

## Cache Components request-time boundary (Milestone 6 review)

The shared server client factory begins with `await connection()` before creating
Supabase or validating cookies. Supabase's `__loadSession` reads `Date.now()` for
expiry checks. All protected page callers render under Suspense, so their private
content streams at request time. Auth/session objects are never put into a shared
cache. See DIAGNOSTICS.md for the clock trace and authenticated HTTP/browser
regression runner. This does not alter the existing authorization or cookie model.
