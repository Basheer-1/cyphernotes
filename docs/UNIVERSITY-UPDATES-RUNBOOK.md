# University Updates newsroom — operating guide

## Purpose and trust
This is a student-maintained, public, searchable archive of SMIU notices and news.
It is **not an official university communication channel**. University website links
identify the source of a notice; they do not imply endorsement.

## Roles (additive)
- **Student**: publicly read all published updates without signing in.
- **Updates Editor**: maintain their own private draft updates.
- **Contributor**: existing role remains completely independent of Updates Editor.
- **Administrator**: grant/revoke Updates Editor, review all submissions, publish,
  pin, archive, and return posts to draft.

The existing `staff_members` role field is NOT expanded or overwritten. An account
can simultaneously hold `contributor` and `Updates Editor`. Revocation never
deletes existing notes or changes other account roles.

## Workflow
1. Admin opens `/admin/updates` and grants permission by **verified Student ID**.
   Only currently active, verified identities are eligible; unverified claims
   cannot be given newsroom access.
2. Editor opens `/updates/manage` to prepare a draft with a searchable title,
   concise summary, readable body, category, optional department, source name,
   source type/URL, event date and/or deadline.
3. Editor checks the announcement against an original source and does not
   include student personal data or private group chat screenshots.
4. Admin opens `/updates/manage?status=draft`, checks dates and source,
   then publishes. Pin only urgent/current items. The publication timestamp
   and reviewer are recorded.
5. Public article appears at stable `/updates/<slug>`; anonymous visitors may
   filter by category, department, source type, month, deadlines, and search.
6. If information changes, the admin edits the existing record or archives it
   rather than creating contradictory duplicate notices. Include a dated
   correction note in the article body when an important detail changes.

## Source labels
- `university_website`: requires https URL to `smiu.edu.pk` or its subdomains,
  enforced by application and database. Original URL is linked on the article.
- `campus_notice`: departmental/campus communication, may lack a public link.
- `community_report`: information from student groups, clearly labeled
  independent and not an official statement.

Do **not** auto-import WhatsApp forwards or claim they were independently verified.
This release does not send notifications, contact WhatsApp users, or ingest chats.

## Data security
- Public and anon can read only `status='published'`.
- Non-admin editor can only create/edit their own drafts; their permission is
  checked against active verified identity at database request time.
- Only admins can publish or pin. Server actions also verify the admin role.
- All text rendered as plain text (no submitted HTML execution).
- No changes to existing Notes/R2 media, PDF conversion, authentication or
  contributor application flows.
- Role management RPCs are callable only by authenticated clients and enforce
  `private.is_admin()` before reading confidential records or mutating grants.
- The public page starts empty; only reviewed updates are published.

## Acceptance
- Verify anonymous user sees only published posts.
- Verify editor can save own draft but cannot publish it or read another editor's draft.
- Verify student can hold both Contributor and Updates Editor role.
- Verify revocation takes effect without changing contributor permissions.
- Verify an `smiu.edu.pk.evil.example` link is rejected as University website.
- Verify dates can be entered separately, including a registration deadline
  before the event itself.
- Verify mobile navigation, article links, pagination and filters.

## Rollback
The migration is additive. To revert the UI, redeploy the prior stable
application. Keep the tables and editorial records to avoid unnecessary data
loss; do not drop them during routine rollback.
