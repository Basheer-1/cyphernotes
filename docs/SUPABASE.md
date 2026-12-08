# Supabase database and Storage foundation

## Original foundation schema

The original foundation included eight public application tables: `staff_members`,
`departments`, `subjects`, `notes`, `note_files`, `note_renders`, `note_pages` and
`contact_messages`. Both private counter tables (`contact_rate_limits` and
`viewer_rate_limits`) also have RLS. Ten migrations apply in order; the final
production-security migration restricts contact submission to its Edge writer.
Both `notes` (original PDFs) and `note-pages` (converted WebP) are private buckets.
VIEWER.md, CONTACT.md and DEVELOPER-HANDOFF.md cover their later-stage behavior.
The foundation description below is retained where compatible with those updates.

## Model

- `staff_members`: Auth user ID and admin/contributor role. Members can read their
  own membership. Only a trusted database operator provisions or revokes roles.
- `departments` → `subjects` (department, semester, code) → `notes`.
- Notes contain public-safe catalogue metadata, draft/published status, immutable
  author/identity, and creation/update timestamps. No email or file URL is public.
- `note_files`: one canonical `<note UUID>/document.pdf` path per note; no public
  access. PDF files live in the private `notes` bucket (PDF MIME, 20 MiB maximum).
- Private schema helpers use fixed empty search paths and restricted execution
  grants. Role checks read database membership, never user-editable Auth metadata.

## Permission matrix

| Actor | Catalogue | Published metadata | Drafts | Files | Publish | Roles |
| --- | --- | --- | --- | --- | --- | --- |
| Visitor | Read | Read | None | None directly | No | None |
| Auth user without staff role | Read | Read | None | None | No | Own membership only |
| Contributor | Read | Read | Own CRUD | Own read; own draft insert/delete | No | Own membership only |
| Admin | Manage | Manage | Manage all | Read/insert/delete all linked files | Yes | Own membership only |
| Trusted operator | Manage | Manage | Manage | Manage through Storage API | Yes | Provision/revoke |

Published notes and their PDFs are immutable to contributors. Admins can unpublish
a note before replacement. No Storage UPDATE policy means no upsert. UUID paths
and metadata separation prevent anonymous enumeration of storage paths.

## Original foundation setup

For an independent deployment today, use the [current handover and fork guide](HANDOVER-AND-FORK.md) and review the full [migration directory](../supabase/migrations/). The SQL and role setup below describe the original foundation.

1. Create a free Supabase development project in your own account. Disable public
   signups and anonymous Auth sign-ins; invite only approved staff. No visitors
   need Auth accounts. Configure redirect allowlists when the login milestone starts.
2. With the Supabase CLI installed, run `supabase login`, then
   `supabase link --project-ref YOUR_PROJECT_REF`. Preview with `supabase db push
   --dry-run`; apply with `supabase db push`. Alternatively execute the migrations
   in filename order in the project's SQL editor. Do not mix migration tracking
   approaches or rerun already applied files manually.
3. Invite the first administrator in Auth. Verify that user's UUID in the dashboard,
   then execute as a trusted database operator (replace the placeholder):

   ```sql
   insert into public.staff_members(user_id, role)
   values ('REPLACE_WITH_VERIFIED_AUTH_USER_UUID'::uuid, 'admin');
   ```

   Add approved contributors similarly with role `contributor`. Public signup alone
   never grants staff access. Do not use user metadata to assign roles.
4. Verify Security Advisor findings and private bucket settings. Populate approved
   departments and subjects as an admin or operator. No seed data is supplied.
5. Later application integration uses the public URL/publishable (or existing anon)
   key with RLS. Keep secret/service-role keys server-only: never prefix them with
   `NEXT_PUBLIC_`, print them, or commit them. Existing `.env.example` is preserved.
   Database credentials also belong outside source control.

These migrations assume a fresh Supabase project with standard `auth` and
`storage` schemas. Review existing policies before applying to a nonempty project:
PostgreSQL permissive policies combine with OR, so unrelated broad policies can
weaken protection. Existing buckets/policies intentionally cause a conflict rather
than silently overwriting infrastructure. Changes after application use new migrations.

## File lifecycle and viewer boundary

Create a draft note, insert its `note_files` record, then upload using the staff
session to the exact canonical path. Validate PDF magic bytes/content server-side
before publishing; MIME restrictions alone cannot establish that a file is safe.
Publishing must check successful upload and PDF validation in the future server
workflow; this schema does not certify content or object existence.

For removal, delete the object through the Storage API before deleting its file
record or note. Cascading database deletes do not remove physical Storage objects.
Do not delete rows directly from `storage.objects`; that leaves physical files.
An operator must reconcile interrupted workflows/orphans. Keep authored files
backed up separately and plan explicit author reassignment before deleting staff
Auth accounts; note ownership uses a restrictive foreign key.

Visitor viewing will require a server route that verifies published status, looks
up the private path and serves content or issues a short-lived signed URL. Do not
add anonymous Storage SELECT to make the viewer work. Signed URLs remain usable
until expiry, even after unpublishing. Select a short expiry in that later milestone.
A viewer can omit download controls, but cannot guarantee prevention of copying
content that a browser receives. There is no visitor download button in this work.

## Verification

```bash
npm ci
npm run lint
npm run typecheck
npm run build
npm run test:security
npm audit --omit=dev --audit-level=high
```

`test:security` uses development-only PGlite (embedded PostgreSQL), creates minimal
Auth/Storage schema fixtures, executes all real migrations and the SQL tests.
It tests anonymous/nonstaff/peer isolation, owner access, denied publication,
immutable ownership, denied self-promotion/unlinked uploads, admin publication and
bucket configuration. It requires no secrets or external database and rolls back
fixtures. This validates PostgreSQL policy execution, not the Supabase HTTP APIs.

Before hosted rollout, run `supabase/tests/rls.sql` with psql and
`ON_ERROR_STOP=1` against an empty, disposable migrated Supabase test database.
It assumes no existing notes; never run it against production. Then use two real
staff sessions and one anonymous client to test Storage upload, read, delete,
blocked peer paths, oversize/non-PDF rejection and expired signed URLs through the
actual API. Verify ordinary authenticated users cannot create notes. The hosted SQL suite now passes on the development project; staff-session HTTP
checks remain pending. See HOSTED-VALIDATION.md for current results.

Sources: [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security),
[Storage access control](https://supabase.com/docs/guides/storage/security/access-control),
[private buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals).
