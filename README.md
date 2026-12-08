# SMIUNotes — Website

> Independent, student-run study notes and university updates for SMIU. **Not an official university service.**
>
> **Production:** https://smiunotes.com · **Android app:** [Basheer-1/smiunotes-app](https://github.com/Basheer-1/smiunotes-app) · **Documentation review:** 22 November 2026.

## Start here: new maintainer / contributor handover

For all three repositories, start with the [handover and independent fork guide](docs/HANDOVER-AND-FORK.md). It covers service ownership, separate infrastructure, and end-to-end verification.

This README is the **entry point for somebody taking over the project**. Read the architecture and security boundaries before changing code. The older `docs/` files contain valuable implementation and milestone evidence, but some were written before the public launch and still refer to **CypherNotes**, the former brand, or a **closed launch gate**. Treat historical dates, milestone statuses, old endpoints, storage-primary descriptions, and pricing as **historical**, not confirmation of today's production configuration.

**Suggested first-day checklist:**

1. Request least-privilege access to the GitHub repository, relevant Vercel project, Supabase project and Cloudflare R2/Turnstile settings. **Do not request passwords in chat or commit secrets.**
2. Read this README; then `docs/DEVELOPER-HANDOFF.md`, `docs/SUPABASE.md`, `docs/AUTH.md`, `docs/NOTES.md`, `docs/VIEWER.md`, `docs/SECURITY-REVIEW.md`, and the relevant newer migrations/code.
3. Clone and run the website locally on an isolated development backend. Observe Home, browsing, note reader, updates, community and student login before editing.
4. Run the checks below. Create a feature branch, make one narrowly scoped change, test it, open a PR, validate on a protected preview, and only then promote after owner approval.
5. Coordinate **mobile API changes** with the Flutter repository. Do not deploy a breaking API change without testing both clients.

## Product and access model

SMIUNotes is an educational platform offering publicly browseable published notes and university updates, with student identity flows for protected interactions. Capabilities include course/department/semester discovery, search, a PDF-to-watermarked-page note viewer, updates and deadlines, community discussions, profiles, bookmarking/study library, contributor applications, student verification, and role-specific staff/admin/editor operations. Availability and exact permission checks may evolve; inspect the relevant routes and live RLS policies before assuming access.

| Actor | Typical scope |
| --- | --- |
| Visitor | Read published notes, public updates, public discussions and informational pages |
| Student | Authenticated profile, library/bookmarks and authorized interactions subject to account/verification state |
| Contributor | Approved staff workspace, own eligible drafts and submissions |
| Updates editor | Authorized newsroom/update workflows |
| Admin | Catalogue, publication, moderation, verification and oversight controls |

**Roles are enforced server-side** in application logic, Supabase Auth / database policies and privileged functions; hiding a button is not authorization. The project is not a university-managed identity provider.

## Stack (checked against repository files)

| Layer | Technology | Why it exists |
| --- | --- | --- |
| Website | **Next.js 16.4.5**, App Router, **React 19.3**, **TypeScript 5** | Routes, server rendering, server actions, typed application code |
| Styling | **Tailwind CSS 4**, site CSS, **Inter / Space Grotesk** | Responsive UI, accessible typography and light/dark appearance |
| Backend | **Supabase** (PostgreSQL, Auth, RLS, Edge Functions) | Identity, structured records, authorization and server-side operations |
| Media | **Cloudflare R2**, private storage/signed URLs; historical Supabase Storage integration | Private originals and rendered note media; verify the active code path before migrations |
| PDF pipeline | **pdfjs-dist 6**, WebP page conversion, **sharp** | Render and optimize pages; keep original PDFs private |
| Abuse mitigation | **Cloudflare Turnstile**, server checks and rate limiting | Limit automated/spam actions |
| Hosting / delivery | **Vercel**, GitHub | Builds, preview/production deployment, source review |
| Companion | **Flutter** Android app using `/api/mobile/v1/*` | Separate native client for the same platform |

High-level data flow:

```text
Browser -> Next.js pages/actions/API -> Supabase Auth + PostgreSQL (RLS)
                                   |-> private media access / R2 signed objects
                                   |-> Supabase Edge Functions and Turnstile checks
Flutter -> HTTPS /api/mobile/v1/* -> server authorization -> same core data
```

**One ecosystem does not mean automatic real-time synchronization.** Both clients should read the same authoritative server records, and use explicit refresh/invalidation. Check new API changes, cache behavior and publishing status in both apps.

## Where to find the code

| Path | Responsibility |
| --- | --- |
| `src/app/` | App Router pages, layouts, server actions and HTTP routes |
| `src/components/` | Shared UI and reader components |
| `src/lib/` | Auth, Supabase clients, browsing, notes, media and domain helpers |
| `src/config/` | Site-level configuration / branding |
| `src/proxy.ts` | Session-cookie refresh and request protections; **not** a replacement for per-route authorization |
| `supabase/migrations/` | Versioned schema/policies/functions; apply in order |
| `supabase/functions/` | Privileged Supabase Edge Functions |
| `supabase/tests/` | Database permission and policy checks |
| `tests/` and `scripts/` | Regression tests, tooling, safety checks |
| `docs/` and `reports/` | Handover notes, historical acceptance evidence, operational guidance |
| `.github/workflows/` | CI workflows (inspect current triggers and required checks) |

Some names still contain `cypher` or `CYPHERNOTES_` from the original branding. **Never rename configuration keys, table names, domains, buckets or database objects only for cosmetic consistency.** Trace usage and plan a compatibility migration.

## Local setup

**Prerequisites:** Git, **Node.js 24.x** (see `.nvmrc`), npm, a development Supabase environment, and access to test-only provider configuration if exercising protected flows.

```bash
git clone https://github.com/Basheer-1/cyphernotes.git
cd cyphernotes
nvm use                  # or install Node 24 first
npm ci
npm run setup            # prepares local public config if absent
npm run dev
```

Open the localhost URL printed by Next.js. `npm ci` invokes postinstall scripts that prepare configuration/PDF assets; read them before changing their behavior. `.env.example` is a *template*, not permission to use the owner's backend for destructive testing. Use separate nonproduction credentials and do not commit `.env.local`.

Relevant environment names include `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `TURNSTILE_SITE_KEY`, `CYPHERNOTES_PUBLIC_LAUNCH`, `STUDENT_OTP_ENABLED` and server/Edge-only credentials. **Discover additional current variables from `process.env` references and deployment settings, not from guesses.** Public/publishable keys are not service-role credentials; service-role, R2 secret and Turnstile secret values stay server-side. Never paste real credentials into an issue or log.

**Important:** The `src/proxy.ts` production launch gate checks `CYPHERNOTES_PUBLIC_LAUNCH`. Treat this as a potentially production-critical variable; do not flip it or remove protection during a documentation/feature change.

## Testing and quality gates

```bash
npm run lint
npm run typecheck
npm run typecheck:edge
npm run build
npm run test:security
npm run test:auth
npm run test:notes
npm run test:browse
npm run test:media
npm run test:conversion
npm run test:contact
npm run test:students
npm run test:contributors
npm run test:production
npm run audit:secrets
npm audit --omit=dev --audit-level=high
```

Other available scripts: `npm run test:auth:http`, `npm run test:auth:routes`, `npm run test:launch`, `npm run test:students:db`, `npm run audit:history`. Some require a built app, specific local fixtures or an **isolated** DB; read their script and documentation first. A passing local test is not a substitute for hosted integration/security review. Never run destructive SQL fixtures against production.

Manual acceptance after an API/UI change: public browsing and note rendering; empty/search/filter states; student login/logout/recovery; verification/permissions; updates status/deadline/apply behavior; community reads/writes; admin/editor authorization; responsive design; accessibility; and Flutter client compatibility. Confirm new items appear after refresh without requiring an app restart.

## Core workflows (learn these before modifying them)

**Notes:** A permitted contributor submits a draft and uploads a PDF. Page conversion creates watermarked WebP media. An authorized admin reviews/publishes; the public reader fetches only approved pages through time-limited access. No download UI is *not* a guarantee against copying. Check current R2 vs Supabase storage paths, signed URL handling, deletion and orphan cleanup.

**Student account:** Student ID/email verification, ownership/claim rules, account state, provisional card review, roles and recovery are security-sensitive. Check present implementations and RLS rather than trusting older OTP milestone docs.

**Updates:** Updates have category/stream, publication/deadline status and optional application action. Ensure clients agree on active/upcoming/expired rules; disable expired Apply actions in both website and app; apply deadline logic consistently in the API/UI and tests.

**Community:** Public reading may be available; posting/moderation requires current server authorization. Validate ownership, visibility, sanctions, rate limits and moderation audit behavior before editing.

**Mobile compatibility:** Inspect `src/app/api/mobile/` (where applicable) and the app's `lib/services/`. Maintain a stable `/api/mobile/v1/` contract, bounded payloads, explicit error responses and additive schema/API changes. Check published-note/updates refresh and auth/token error behavior.

## Deploy, rollback and operations

1. Work on a feature branch; link a focused PR with change description, checks, screenshots and migration/API impact.
2. Run tests and review **RLS**, secrets, storage access, permission changes, migration irreversibility, and whether mobile needs an updated release.
3. Validate a **protected Vercel preview** with safe test accounts; do not alter collaborators' preview environments without agreement.
4. Obtain owner approval before merging/promoting production. Preserve existing Git, Supabase database and R2 object backups; backups are distinct from source Git history.
5. Deploy the approved web commit and any explicitly reviewed SQL/Edge updates in a compatible order. Smoke-test actual production URL, relevant auth roles, private drafts, media, updates and mobile app.
6. For rollback, redeploy a previous known-good web commit; **database migrations and object operations are not automatically rolled back**. Restore only under a planned recovery procedure.

Logs: inspect Vercel runtime/deploy logs, Supabase Auth/Edge/database logs and R2 usage/errors, without recording email addresses, student cards, tokens or signed URLs in public tickets. Review domain/DNS, SMTP provider, push service, quotas, backups and access periodically. Never hardcode provider pricing or quota estimates into operational assumptions.

## Learning roadmap (beginner to independent maintainer)

| Stage | Learn | Practical exercise / completion check |
| --- | --- | --- |
| 0 — Orient | Git branches, PRs, CLI, HTTP, JSON, browser devtools | Clone, navigate folders, identify requests and review an existing PR |
| 1 — Web basics | HTML, CSS, modern JavaScript, responsive design | Build a standalone responsive notes card |
| 2 — TypeScript + React | Types, props, state, hooks, component structure | Modify a local search/filter component with tests |
| 3 — Next.js | App Router, server vs client components, actions, caching, routing | Trace one page from request to database and back |
| 4 — SQL + Supabase | Joins, migrations, Auth, JWT, RLS, Storage, Edge Functions | Reproduce a permissions test on a disposable DB |
| 5 — Media + security | PDF.js, WebP, signed URLs, least privilege, validation, Turnstile | Explain why private PDFs are never publicly exposed |
| 6 — Integration | Mobile `v1` API, HTTP status handling, refresh, compatibility | Add a test-only API field consumed by both clients |
| 7 — Operations | CI, Vercel previews, secrets, logs, migrations, backup/rollback | Ship a low-risk reviewed PR to preview; write a rollback plan |

Suggested pace: **6–10 weeks** of consistent study, adaptable to prior skills. Do not start with database schema redesign or production deploy permissions. A contributor is ready to handle a feature independently when they can trace it end-to-end, write a regression test, explain authorization, ship to preview and document rollback impact.

## Contributing rules

- Open an issue describing expected behavior and affected web/mobile endpoints; use branches such as `feat/...`, `fix/...`, `docs/...`.
- Keep changes reviewable and compatible with the other client. Separate data migrations from cosmetic refactors.
- Add unit/integration/security tests wherever behavior changes. Check accessible keyboard/touch layouts and loading/empty/error states.
- Do not commit student roster exports, personally identifiable records, credentials, signing keys, receipts or card images.
- Do not bypass RLS, disable Turnstile, expose original private PDFs, or grant staff roles from client-controlled input.
- Record what changed, how to test it, whether an app rebuild is necessary and whether any one-time operator step is required.

## Documentation index and maintenance

Start with [Developer handoff](docs/DEVELOPER-HANDOFF.md), [Owner guide](docs/OWNER-GUIDE.md), [Supabase architecture](docs/SUPABASE.md), [Authentication](docs/AUTH.md), [Notes](docs/NOTES.md), [Viewer](docs/VIEWER.md), [Browse](docs/BROWSE.md), [Search](docs/SEARCH.md), [Security review](docs/SECURITY-REVIEW.md), [Diagnostics](docs/DIAGNOSTICS.md), and [Production history](docs/PRODUCTION.md). Also inspect current migrations, code and deployment settings—they take precedence over dated narrative documents.

**Documentation maintenance rule:** Update this README and the companion mobile README whenever a feature adds/changes an API, permission, environment variable, release step or provider integration. Recheck the live implementation before claiming a feature is deployed. Historical evidence stays historical rather than being silently rewritten.
