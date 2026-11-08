# Development issue investigation — 8 November 2026

The reported overlay count was “3 Issues”; the actual messages/stacks were not
provided. The user's local browser tab is not accessible in this environment.
A number alone cannot identify three specific underlying errors.

Observed and addressed:

- Reproduced a Turbopack persistent-cache failure during builds: “Failed to open
  database / Loading persistence directory failed / invalid digit found in string”.
  Disabled the documented development/build filesystem cache options while
  retaining Turbopack and Cache Components. Subsequent builds passed without
  clearing caches. The tradeoff is less warm-start compilation reuse.
- Moved the synchronous theme initializer into the actual root `<head>`, where
  it applies before body parsing without Next Script scheduling. The stored
  palette and visual design are unchanged. This corrects script placement; it
  is not proof that it caused the user's three messages.
- Locally pinned and synchronized PDF.js worker and supporting assets to avoid
  API/worker version mismatches. The production worker URL check passes.
- Fixed converter lifecycle so reserving a conversion or refreshing cookies does
  not unmount/cancel the running browser renderer midway through its job.

Development SSR requests for home/login/protected routes produced clean server
logs. Production build, lint and TypeScript checks pass. No setting disables or
hides the development indicator, and these checks do not establish that the
user's exact three browser/hydration messages have disappeared.

Use the updated ZIP with the old server stopped, run npm ci, restart development
and reload the page. If the counter remains, expand it and supply **all three
messages and stacks**. That evidence is required to reproduce browser-only errors
rather than guessing at them. Do not include passwords, cookies or tokens.

`node scripts/diagnose-dev.mjs` runs a short anonymous SSR diagnostic on its own
local port; it is not a substitute for the browser overlay or a logged-in UI test.

## Milestone 6 review fixes — 8 November 2026 (PKT)

The user supplied five concrete blocking-route reports for `/admin`, `/staff`,
`/staff/notes/new`, `/staff/notes/[id]`, and `/staff/notes/[id]/preview`.
These replace the earlier unspecified overlay-count report for this review.

### Clock-read trace and correction

No application `Date.now()` call exists in the protected Server Components.
Their shared path is `requireAdmin` / `requireStaff` → `getStaff` → server
`createClient` → Supabase `auth.getUser()` → `_useSession` → `__loadSession`.
The installed `@supabase/auth-js` 2.119.0 expiry check computes:
`currentSession.expires_at * 1000 - Date.now() < EXPIRY_MARGIN_MS`.
See `node_modules/@supabase/auth-js/src/GoTrueClient.ts`, `__loadSession`;
the observed runtime stack points to `dist/main/GoTrueClient.js:2541`.
A regression test using the real SSR client, a fixture session cookie and an
isolated Auth response records this clock-read stack. Other SDK expiry/recovery
paths also read the clock. The viewer's separate `Date.now()` calls run inside
client effects to renew image URLs; they are not this server prerender path.

`src/lib/supabase/server.ts` now awaits `connection()` before cookie access,
client construction and session validation. This explicitly stops prerendering
before third-party request/clock-dependent work. The five pages already render
their private async components inside Suspense; these boundaries remain in place.
The central fix also covers login and catalogue callers without duplicating it
across every page. No private cache or cached auth result was added. Cache
Components, ESLint, TypeScript, getUser validation, membership checks, owner
checks, HttpOnly cookies and the no-store proxy are retained. No database, RLS,
Storage or hosted account changes were needed.

### Shared note-card metadata

`src/components/browse/note-cards.tsx` now displays department, course code and
semester in the top metadata paragraph, e.g.
`Computer Science · CS101 · Semester 1`. Only the subject name remains below.
The paragraph wraps long text. Home and Browse both use this shared component;
color tokens, glass surfaces and the responsive grid are unchanged.

### Verification and limits

Passed ESLint, TypeScript, optimized production build, Edge-function typecheck,
eight Auth tests, four browse tests, existing note/media/real PDF.js conversion
regressions, and the full isolated seven-migration RLS/security suite. Full npm
audit: zero vulnerabilities. Production HTTP tests passed anonymous/forged-cookie
denial for all five routes, public browse routes, local worker and viewer input
validation.

Added `npm run test:auth:routes`: starts a real Next development server with
loopback-only Auth/REST/media fixtures. It exercises the actual login/logout
Server Actions and SSR cookie handling, all five admin routes, contributor
ownership, admin denial and peer draft/preview denial. It checks no-store and
scans development logs for blocking-prerender/Suspense errors.

Chromium 141 / Playwright 1.56.1 also passed the browser mode: all five routes,
anonymous redirects, admin and contributor login/logout, ownership guards,
Home/Browse top metadata, department appearing once, narrow-screen overflow and
theme interaction, with no page errors, hydration errors or blocking-route
messages. Font downloads initially failed in this environment. The isolated
runner therefore serves a production-build font through a test-only Next font
mock; normal application font configuration is unchanged. This test validates
behavior and basic layout, not pixel-perfect cross-browser typography.

These authenticated checks use local upstream fixtures, not the user's hosted
password/session. Hosted authorization rules are separately exercised by the
isolated SQL/RLS regression suite. No real accounts or notes were changed.

Reproduce after `npm run build` with `npm run test:auth:routes`. Optional browser
mode needs Playwright and its matching Chromium installation:

```sh
npm install --prefix /tmp/cyphernotes-test-tools --no-save playwright@1.56.1
node /tmp/cyphernotes-test-tools/node_modules/playwright/cli.js install chromium --only-shell
CYPHERNOTES_TEST_BROWSER=1 \
CYPHERNOTES_PLAYWRIGHT_MODULE=/tmp/cyphernotes-test-tools/node_modules/playwright/index.mjs \
npm run test:auth:routes
```

The runner uses ports 3192/3193 and test-only dummy identities. Keep it separate
from a running development server in the same project. Its public service URL
and key override apply only to the spawned test process; `.env.local` is untouched.
No extra production dependency or configuration switch is required.
