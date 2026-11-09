# CypherNotes

Free educational notes for SMIU students. Next.js 16 App Router, TypeScript,
Tailwind CSS v4, Supabase PostgreSQL/Auth/private Storage, hosted on Vercel.
Educational content requires an approved, email-verified student or staff session.
The original dark/light liquid-glass design is preserved.

Public beta: https://cyphernotes.vercel.app . **Development Complete — Pending Independent Security Review.**
See [production activation, tests and remaining review scope](docs/students/PRODUCTION-ACTIVATION.md).

## Student self-registration — deployed

Continues the existing OTP feature with self-supplied email registration, atomic
claims, returning login and admin dispute/recovery controls. Email verification
proves mailbox control, not ownership of an unclaimed Student ID; first successful
claim wins. Production was activated with explicit owner approval on 9 November 2026.
Start with [Student handoff](docs/students/README.md),
[Import report](docs/students/IMPORT-REPORT.md) and
[Test report](docs/students/TEST-REPORT.md). The supplied roster validates to4,944
records after the explicitly authorized row1889 exclusion. No real student data
or email service credentials are stored in the repository.

## Current update

Public beta is live. Lecturer names, contributor public credits and an original decorative SMIU-inspired SVG background are documented in [Note credits](docs/NOTE-CREDITS.md). Older prelaunch records below are historical.

## Handoff status

**Milestone 9: Development Complete — Pending Independent Security Review.**
Public launch is disabled. Production and Preview project launch variables are
closed; Vercel deployment protection remains enabled. No public bypass link or
paid service is part of this delivery.

Start with [Developer handoff](docs/DEVELOPER-HANDOFF.md),
[Final test report](docs/TEST-REPORT.md), [Independent security review](docs/SECURITY-REVIEW.md),
[Production record](docs/PRODUCTION.md) and [Owner guide](docs/OWNER-GUIDE.md).
The real protected Contact/Turnstile/Admin Inbox test passed. Inaccessible hosted
Lighthouse/assistive-technology and independent penetration tests are explicitly
Not Verified; they do not block this owner-authorized development handoff.

## Development

Use Node.js 24 and npm (`.nvmrc` is included). Run `npm ci`, then `npm run dev`.
The public home and browse pages use Supabase public development configuration. A fresh local `npm ci` safely prepares public development configuration when no
local environment file exists; `npm run setup` also performs this step. Existing
configuration is preserved, and CI/Vercel/production setup is skipped. Run
`npm run dev` and open `/login`; a provisioned staff account is required.

## Checks and documentation

Run `npm run lint`, `npm run typecheck`, `npm run build`, and
`npm run test:security`, `npm run test:auth`, `npm run test:notes`, `npm run test:browse`, `npm run test:media`, `npm run test:conversion`,
`npm run typecheck:edge`, and (after build)
`npm run test:auth:http` and `npm run test:contact`. After build, `npm run test:auth:routes` tests authenticated
development flows with local upstream fixtures (optional Chromium mode is in
docs/DIAGNOSTICS.md). Audit production dependencies with
`npm audit --omit=dev --audit-level=high`.

- [Milestone verification and approval boundary](docs/MILESTONES.md)
- [Database setup, permissions and security tests](docs/SUPABASE.md)
- [Hosted development validation and remaining checks](docs/HOSTED-VALIDATION.md)
- [Staff authentication, configuration and acceptance checks](docs/AUTH.md)
- [Catalogue and draft-upload foundation](docs/NOTES.md)
- [Milestone 5 converted pages, publishing, viewer and free-tier review](docs/VIEWER.md)
- [Milestone 6 public home, browsing, search and acceptance](docs/BROWSE.md)
- [Milestone 7 full-text search, tags and acceptance](docs/SEARCH.md)
- [Milestone 8 Contact, privacy, admin inbox and acceptance](docs/CONTACT.md)
- [Development overlay investigation](docs/DIAGNOSTICS.md)

Do not commit `.env` files, private keys, database passwords or service-role keys.
Keep `.env.example` empty of secret credentials; only public project values belong there. Build output and dependencies are ignored.

## Read and publish existing notes

Open an uploaded draft in `/staff`, convert its PDF to pages, preview all pages,
then publish as admin. Visitors use `/notes/<UUID>` without signing in. Originals
remain private; the reader displays watermarked WebP canvases with 60-second URLs.
No download/print controls are included. Copying deterrents cannot prevent
screenshots or network capture. Use Home or `/browse` to find published notes by title, course code, department,
semester and subject. See docs/BROWSE.md for the acceptance checklist.


## Search

Use `/browse` for weighted full-text search across titles, descriptions, tags,
subjects and course codes. Try `loops`, `"loop patterns"`, or `iteration OR homework`.
Best match is the default; Recent and Title remain available. Staff edit optional
comma-separated tags on drafts. Only published notes appear in public results.
See docs/SEARCH.md for the Milestone 7 acceptance checklist and current limits.


## Contact and inbox

Visitors can submit `/contact` without login. Administrators use `/admin/messages`
from the dashboard to review, mark read/unread and delete messages. About,
Disclaimer and Privacy links now work. The public contact email is still unset;
no admin email is used as a public address. No SMTP configuration is required.
See docs/CONTACT.md for spam limits, privacy details and the acceptance checklist.
