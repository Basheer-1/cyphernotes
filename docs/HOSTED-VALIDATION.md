# Hosted development validation — 8 November 2026

## Project

- Name: CypherNotes Development
- Project reference: `qwfofzydcypusgylukdr`
- Region: Singapore (`ap-southeast-1`)
- Quoted project cost: $0/month at creation; no paid branch or upgrade requested.
- Dashboard: https://supabase.com/dashboard/project/qwfofzydcypusgylukdr
- Public API URL: https://qwfofzydcypusgylukdr.supabase.co

No secret API keys or database passwords are included. Milestone 4 adds public
development configuration to `.env.example`; see AUTH.md.
The plugin was used to apply the prepared migrations to this new empty project.
Local migration filenames now match the versions recorded by the hosted database:

| Version | Migration |
| --- | --- |
| 20261108093544 | initial_schema |
| 20261108093558 | private_storage |
| 20261108093813 | consolidate_rls_policies |

Do not reapply these migrations manually to this project. Link the CLI to this
project and inspect `supabase migration list` before future pushes. A fresh local
database can apply all three in order.

## Results

- Hosted SQL regression suite passed before and after policy consolidation.
- Tested anonymous/nonstaff/peer isolation, contributor draft edits, denied
  contributor publication, immutable ownership, denied self-promotion, denied
  unlinked uploads, owner PDF-row access, admin publication and bucket settings.
- All fixtures were transactional and rolled back. Counts after the first hosted
  run confirmed zero notes, staff, Auth users and Storage object records.
- Anonymous HTTP GET to notes: 200 with an empty array (fresh catalogue).
- Anonymous HTTP GET to note_files: 401 permission denied, as intended.
- Anonymous HTTP bucket listing: 200 with an empty array, no file disclosure.
- Anonymous PDF upload rejected by Storage RLS (HTTP 400, embedded AccessDenied/403).
- Public Auth settings show anonymous sign-ins disabled, email confirmation enabled,
  and public signup was initially enabled. It was subsequently disabled and saved
  through the Supabase dashboard on 8 November 2026.
- Security advisor: zero findings after migrations and policy cleanup.
- Performance advisor: overlapping permissive SELECT warnings resolved. Two
  unused-index informational notices remain on this empty project. Retain the
  subject-browse and contributor indexes for their intended application queries.
  Reference: https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index
- Local ESLint, TypeScript, embedded PostgreSQL tests and production build passed.

## Remaining acceptance work

Staff accounts have not been provisioned or invited. No emails were sent. The database milestone preserved the existing design preview. Milestone 4 now
adds server-side staff Auth and protected workspace shells; see AUTH.md.

Public signup is now disabled, verified in the saved dashboard settings. Anonymous
sign-ins remain disabled; email confirmation remains enabled. The current connector does not expose Auth configuration
updates. Do not assume signup is disabled just because RLS prevents nonstaff
access. Account provisioning must use verified user identities.

Actual staff-session Storage HTTP uploads/deletes, MIME/size rejection and
signed-URL expiry tests remain pending account setup. SQL Storage policy tests
verify PostgreSQL permissions, not physical object transfer or service behavior.
PDF validation and admin publication workflow checks remain future application
work, as described in SUPABASE.md.

Stop before starting the next milestone and obtain milestone approval.

## Signup restriction completed

On 8 November 2026, disabled “Allow new users to sign up” in Authentication →
Sign In / Providers and saved the change. The saved UI showed the switch off and
Save changes disabled. Anonymous sign-ins remain off and Confirm email remains on.
Staff provisioning and staff-session Storage HTTP checks remain pending.

## Milestone 5 update

Applied `20261108103242_draft_uploads`; expanded hosted SQL tests pass with fixtures
rolled back. Catalogue/note counts remain zero and the existing administrator is
preserved. Current advisor result has no database/RLS findings and one Auth
leaked-password-protection warning (paid-tier feature); see NOTES.md. Prior
zero-finding reports above describe the earlier foundation-stage checks.

## Milestone 5 media/viewer completion

The private note-pages bucket, render/page schema, publication guards and
exact-version publishing migrations are deployed. The note-media function is
active with application-level authentication/authorization. Anonymous draft and
original-PDF requests are denied. Existing user data remains a draft. Current
verification and free-tier constraints are documented in VIEWER.md.

## Milestone 6 public discovery

Applied `20261108125557_public_note_search` to the development project; this is
also the exact local migration version. The invoker-only metadata function is
available to anon/authenticated. Hosted inspection confirmed the real Lecture 1
note is currently a draft without an active render and the public function
returns no rows. Existing data was not modified. The security advisor reports
only the pre-existing Auth leaked-password warning. Production HTTP checks pass
for Home, Browse, all three directories and negative search inputs. See BROWSE.md
for the distinction between isolated positive fixtures and live empty results.

## Milestone 7 full-text search

Applied `20261108140404_full_text_note_search`; eight migration versions now match
locally and remotely. Before/after fingerprints of original editorial/publication
metadata were identical. The new partial GIN index initially used 16,384 bytes.
Hosted anonymous browse and quoted-phrase queries returned one published note;
explicit result projections contained no private metadata. The existing Auth
leaked-password warning remains the only security advisory. See SEARCH.md.

## Milestone 8 contact inbox

Applied `20261108142648_contact_inbox`; all nine migration versions match locally
and remotely. A transaction-scoped anonymous submit probe returned `sent`, its row
was present only inside that transaction, anonymous inbox SELECT was denied, and
the probe rolled back. RLS is enabled. Anonymous execution of the existing admin
helper remains denied. Security notices are the existing Auth password warning
and intentional default-deny RLS/no-policy information on the private counter
table. See CONTACT.md for the exact access model and limits.
