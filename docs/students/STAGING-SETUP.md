# Isolated staging created — 9 November 2026, Asia/Karachi

This supersedes the missing-project blocker in ACTIVATION-STATUS.md. Owner explicitly selected the existing organisation and authorized creation only at $0. Quoted cost: $0/month. No paid service or branch was enabled.

- Name: `cyphernotes-student-staging`
- Ref: `crnyufertisulscgvfle`
- Region: `ap-southeast-1`
- Status after creation: `ACTIVE_HEALTHY`
- Dashboard: https://supabase.com/dashboard/project/crnyufertisulscgvfle
- Production ref remains `qwfofzydcypusgylukdr`; different physical project/database. Production was not migrated or modified.

The empty public/private schema was inspected first. All 14 reviewed source migrations were then applied in order, through `student_self_registration`. Hosted migration timestamps are server-generated; use names/schema definitions to reconcile with the source timestamps, never replay completed migrations just because timestamps differ.

Verification on the actual staging database:

| Check | Result |
|---|---|
| Hosted migration names | All 14 present |
| Original/page buckets | `notes` and `note-pages`, both private |
| Approved students, verified identities, Auth users, notes, stored objects | All zero |
| Direct anon/authenticated directory SELECT privileges | Both false |
| Direct anon/authenticated claim-broker RPC execution | Both false |
| Unprivileged authenticated admin status/recovery-queue calls | Rejected with insufficient privilege |
| Unprivileged reader profile | Null |

No real roster or production user/file/secret was copied. No Edge Function, SMTP credential, public deployment or mail activation was performed in this step. The prepared 4,944-record roster remains outside Git and unimported.

Security advisor findings were reviewed rather than suppressed: seven private default-deny/RLS tables intentionally have no client policies; six authenticated SECURITY DEFINER RPCs are intentional restricted entry points (four enforce current admin role; profile enforces current student authorization; session revocation is caller-scoped). The actual staging negative checks above passed. Guidance: https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy and https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable . Full native Auth/role/end-to-end and distributed concurrency acceptance is still pending.

Next: the owner has created a Brevo SMTP key. Enter it directly in this staging project's custom SMTP password field, never in chat/Git. Follow EMAIL.md for sender, provider host/port/login, template, six-digit/300-second settings and throttles. Keep production SMTP and sending untouched. Configure/deploy the isolated broker and frontend with test-only secrets before enabling test sends, then use a synthetic staging Student ID and the owner's authorized mailbox for the first real OTP. No real roster import or production activation is implied by project creation.
