# Administrator status, disputes and recovery

After separately approved staging/deployment, sign in as an existing administrator, open Admin → **Student access and recovery** (`/admin/students`). Exact ID lookup uses a Server Action POST, not a generated query string, to avoid placing identifiers in ordinary URL/access logs. The result shows approved name, ID, field code, verified email/time and account_status. Ordinary students/contributors cannot execute these RPCs or read the private tables. Every server action calls requireAdmin and every database routine independently checks current private.is_admin().

The oldest50 pending recovery requests are visible. Review them individually; marking handled requests reviewed exposes the next ones. Public `/recover` submissions return a generic status, never identify whether a directory entry exists and never alter account ownership. The request's contact email is unverified and must not be treated as ownership evidence.

## Actions

- **Suspend**: immediately revoke all reader grants, invalidate pending codes, increment claim generation, and block login/claims. Original notes, Auth users and files remain.
- **Reactivate**: restore an existing verified or already admin-targeted recovery record. A fresh OTP/login is needed; old grants are not revived. A reset/unbound record without a recovery target cannot be reactivated this way.
- **Reset association and keep suspended**: clear verified email/time, Auth binding and verified identity; revoke sessions/codes. It does **not** reopen the ID to first-come claiming.
- **Reviewed recovery**: independently investigate the dispute/lost mailbox, choose a verified-through-your-review destination, and record a bounded review reason. This revokes/clears the old association and restricts the next OTP to that destination. It does not set email_verified_at, create reader access, or send an email from the admin form. The student enters the ID and requests/verifies a fresh OTP. Any alternate email they enter is ignored.
- **Mark request reviewed**: record the review outcome; this alone changes no account association/status.

Do not accept knowledge of Student ID, directory name, contact-form assertions or a newly verified arbitrary email as proof of a disputed ID. Use an independently authorized university/student-support process; do not upload identity-document copies/passwords/OTPs into this application. If the facts cannot be resolved, keep access suspended. A recovery destination already bound to another ID or belonging to staff is refused. One email per ID is enforced; multiple-ID exceptions are not silently enabled.

Every change requires a reason and creates a private audit event (actor, student ID, action, reason, timestamp). Avoid unnecessary personal details in free text. A generation/version check rejects stale admin forms after another claim/action; look up the record again after applying an action. Existing Auth accounts are retained, not deleted/reset globally. Already signed page URLs can remain usable until their60second expiry. Keep audit/recovery data private and periodically review retention/database size; no automatic deletion of student records is implemented.
