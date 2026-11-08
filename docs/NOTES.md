# Milestone 5 initial phase — catalogue and private drafts

This records the initial draft-only phase. [VIEWER.md](VIEWER.md) is the current
Milestone 5 completion specification and supersedes statements below that defer
publishing/viewing.

## Delivered behavior

| Route | Access | Purpose |
| --- | --- | --- |
| `/admin` | Admin | Counts and links to catalogue and note management |
| `/admin/catalogue` | Admin | Create, edit and delete unused departments and subjects |
| `/staff` | Staff | Paginated notes; contributors see their own notes, admins see all |
| `/staff/notes/new` | Staff | Create note details as a private draft |
| `/staff/notes/[id]` | Owner or admin | Edit draft metadata, upload/remove PDF, delete draft |

The existing liquid-glass tokens, typography, dark/light theme, home content and
navigation layout remain in place. New staff pages use those components/styles.
The navbar now has a Suspense boundary with the same layout as its fallback:
Next.js Cache Components requires this for unknown dynamic note URLs.

Publishing, public browsing/search and the visitor PDF viewer are not in this
milestone. Nothing uploaded through this workflow becomes public. The product
is still a development preview; the public home page therefore looks the same.

## Workflow

1. Sign in as the administrator and open `/admin/catalogue`.
2. Add a real department with a lowercase slug, then a subject/code and semester
   from 1 to 8. No university catalogue data has been guessed or seeded.
3. Open `/staff`, choose **New draft**, add a title/subject/description and create.
4. Choose a PDF no larger than 20 MiB and upload. The note remains a private draft.
5. Edit metadata as needed. Remove the PDF before replacing it. Draft deletion
   removes the physical file through the Storage API before removing metadata.

Catalogue entries in use cannot be deleted because database foreign keys protect
subjects/notes. The UI asks for confirmation before deletion. Deleting files or
drafts is permanent; do not use the delete control for content you need to keep.

## Architecture

- Public `create_note_draft` RPC creates a draft and its canonical file reference
  in one database transaction. It is SECURITY INVOKER with an empty search path,
  explicit staff check, no anonymous execution and the existing caller RLS.
  Authenticated identity supplies the author; the browser cannot choose one.
- Every Server Action rechecks current staff/admin authorization. Note views and
  mutations explicitly enforce owner/admin access, including for published notes
  whose catalogue metadata is public-readable under RLS. Only drafts are editable.
- Upload preparation creates a Supabase signed upload capability for the exact
  canonical `<note UUID>/document.pdf` path with upsert disabled. There is no
  general upload credential and no service-role/secret key in the application.
- The browser uploads directly to private Supabase Storage with the publishable
  key and that capability. It uses no persistent browser Supabase Auth session;
  the existing session cookie stays HttpOnly. Large PDF bytes do not pass through
  a Next.js Server Action or the Vercel Function request body.
- Completion rechecks ownership and downloads the private file server-side for a
  basic PDF header/trailer/size check. Invalid files are removed if possible and
  the user sees the result. This checks format, not full PDF structure or malware.
  The client also checks format/size for fast feedback; it is not a trust boundary.
- No client-supplied filename becomes a Storage path. Inputs have bounded lengths;
  note/subject IDs must be UUIDs. React renders user text as text, not HTML.
- Notes are listed 20 per page; catalogue selectors currently display up to 1,000
  entries. A larger catalogue will need searchable/paginated selectors.

## Storage limitations and recovery

Signed upload capabilities are valid for two hours, a Supabase service property.
Treat them as temporary credentials: never log, share or persist them. A capability
already issued is not revoked by later staff-role removal or draft deletion.
A delayed upload after deletion can leave an orphan file. It grants no public
read access, but an operator must periodically reconcile orphan objects after
outstanding capabilities expire. No scheduled cleanup job was silently created.

There is no atomic transaction spanning a browser upload, Storage physical bytes
and database mutations. An interrupted upload may exist even if the browser did
not receive success. Refresh the editor before retrying; overwrite is disabled.
If file removal succeeds but metadata deletion fails, the draft remains for retry.
If verification/removal fails, the editor can show an existing file without
certifying it. A stored object is not a trusted validation marker.

Before implementing publishing, revalidate actual file content/existence and
address outstanding upload capabilities, immutability and concurrent removal.
Never publish based solely on the presence of a `note_files` row or the browser's
success message. Full parsing, safe rendering and optional content scanning belong
in the publication/viewer workflow. Private bucket access remains protected now.

## Database changes and migration repair

Applied hosted migration: `20261108103242_draft_uploads.sql`. Its filename matches
the hosted migration history. It adds only the atomic draft-creation function.

Removed `20261108093709_consolidate_rls_policies.sql`, an identical duplicate of
the already-applied `20261108093813` migration. Keeping both would break a fresh
reset. The database test runner now discovers and applies **all** migration files
in order, so this type of packaging error cannot hide behind a hardcoded list.
No existing hosted data or migration-history entries were removed.

## Local setup

Fresh local `npm ci` runs a small postinstall helper that copies public development
configuration from `.env.example` only when no local environment file exists.
It never overwrites an existing configuration and skips CI/Vercel/production.
`npm run setup` provides the same optional operation. Deployment configuration
must be supplied explicitly. `.env.local` remains ignored and excluded from ZIPs.

This fixes the earlier disabled-login experience on a fresh extracted project
without embedding privileged credentials or replacing your existing settings.

## Verification and acceptance

Completed:

- ESLint and TypeScript checks.
- Next.js production build, including dynamic note routes with Cache Components.
- Seven existing auth tests and three note/catalogue/PDF validation tests.
- All migrations executed in embedded PostgreSQL, then the expanded RLS suite.
- Expanded SQL suite passed against hosted Supabase with every fixture rolled back:
  atomic owner/draft creation, file-reference creation, denied nonstaff/anonymous
  RPC execution and denied contributor catalogue writes, plus existing isolation tests.
- Production HTTP tests passed for `/staff`, `/admin`, `/admin/catalogue`, new-note
  and note-detail pages with anonymous and forged-cookie requests: access denied,
  private cache headers and no protected-content disclosure.
- Full npm audit: zero vulnerabilities.
- Setup-helper checks: creates defaults, preserves existing files, skips CI.
- Hosted post-test counts: no departments, subjects or notes; the existing one
  administrator/Auth identity is preserved. No permanent test data was added.

Pending user acceptance in the running app:

- Create/edit a department and subject, create/edit a draft, upload a real PDF,
  refresh, remove/replace it and delete the disposable draft.
- Reject a non-PDF/oversize file; verify another contributor cannot access it.
- Confirm mobile layout, keyboard controls, theme persistence and error recovery.

These end-to-end Storage HTTP operations are not claimed by the SQL permission
suite or anonymous production-page tests. The developer has not accessed the
user's chosen password or authenticated local browser session.

Supabase advisor result: no database/RLS findings; one Auth warning reports that
leaked-password protection is disabled. Supabase documents that feature as
Pro-plan-and-above. The project was kept on the requested free plan.

Run: `npm run lint`, `npm run typecheck`, `npm run test:auth`, `npm run test:notes`,
`npm run test:security`, `npm run build`, then `npm run test:auth:http`.

Sources:

- https://supabase.com/docs/reference/javascript/file-buckets-createsigneduploadurl
- https://supabase.com/docs/guides/storage/security/access-control
- https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection
- https://vercel.com/docs/functions/limitations

Stop here for milestone review; do not start publishing or the public viewer yet.

## Milestone 7 tags

Draft creation/editing now supports bounded comma-separated tags. They are stored
atomically with a new draft and indexed with title/description/course metadata.
See SEARCH.md for validation, permissions and full-text search behavior.
