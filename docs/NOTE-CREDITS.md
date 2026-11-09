# Note credits and campus background — 9 November 2026

## Owner instructions

Open Staff workspace → New draft (or an existing draft). Add **Lecturer names**, separated with semicolons: `Dr. Ayesha Khan; Mr. Ali Ahmed`. A course can have several lecturers: these labels belong to each note, not globally to the subject. Enter **Contributor credit name** as the name intended for public display. Save details, upload/convert as usual, and ask an administrator to review and publish. Names appear on all shared cards (Home and Browse) and in the viewer/preview header.

For a note already published, an administrator opens its editor and uses **Save public credits**. This updates names without unpublishing, replacing files or changing ownership. Contributors can edit their own draft credits; they cannot edit others' drafts or published credits. Optional empty names are hidden. Existing notes start with empty credit fields because no names are inferred or invented. Add their actual lecturer/contributor names through the editor.

## Architecture and privacy

Migration `20261109034204_note_attribution.sql` adds `notes.lecturer_names text[]` (up to five names, each1–120 characters) and `notes.contributor_name text` (up to120 characters), with defaults preserving existing rows. Database constraints reject null lecturer elements, multidimensional arrays and control characters. Application validation trims/deduplicates semicolon-separated names. All text is rendered by React as escaped text.

The contributor credit is an editorial label, not a verified identity or permission claim. `contributor_id` remains the immutable account owner; changing a public credit never transfers access. Existing RLS and column grants retain draft ownership/admin publishing restrictions. Auth emails, sessions and private staff membership are not joined into public data. Admins should verify credits and obtain permission before publishing names. No new public staff directory is created.

The draft RPC accepts optional credit arguments atomically, retaining compatibility with older named calls through defaults. The anonymous, RLS-enforced browse RPC returns only the two new credit fields in addition to its existing public projection. A request-time anonymous query loads published viewer credits after manifest access, while staff preview loads them through getOwnedNote. Edge Functions, signed URL TTL, Storage permissions, search ranking and PDF processing are unchanged. Names are display metadata and are not added to the full-text index in this release.

## Artwork

`public/images/smiu-campus.svg` is an original, small vector illustration inspired by SMIU's historic two-storey arcade and courtyard. The university's official campus photographs were used only as visual reference; no photograph or official seal/logo is bundled. This is a stylized illustration, not an architectural survey or endorsement. CSS layers it decoratively behind existing surfaces, with lower opacity on narrow screens and both themes; it cannot intercept clicks. Reduced-transparency preferences hide it, and print hides it. No remote image request, animation or image library is needed.

## Verification and deployment

Run lint, typecheck, build, notes/browse/Auth tests and `npm run test:security`. The new isolated attribution SQL suite checks draft isolation, peer/anonymous denial, immutable owner, validation, public published credits and administrator corrections. Existing publishing, private-media, contact and full-text SQL suites remain required. Browser card rendering tests check names and HTML escaping. No synthetic fixtures are inserted into production.

Apply the additive migration before deploying the application; previous deployed callers continue to work with defaults. Deploy through the existing private repository/Vercel project without changing launch, protection or service plans. A code rollback can leave the new nullable-free default columns in place; do not drop columns or delete records to roll back UI changes. Existing labels must be entered by an authorized editor: they cannot be inferred reliably from PDFs or emails.
