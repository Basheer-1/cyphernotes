# Student registration rollback / fail-closed recovery

This plan is prepared, not executed. Production changes require explicit owner approval. Preserve existing notes, Auth accounts, PDFs, contacts and verified identities throughout.

| Failure point | Safe response |
|---|---|
| Before production writes | Abort/leave the feature branch unmerged; production stays the existing beta. No database rollback is needed. |
| SQL transaction fails | PostgreSQL rolls back that transaction. Verify migration history/schema; do not continue from an assumed state or rerun unrelated completed migrations. |
| First migration committed, later migration/build fails | Keep education closed and roll forward a compatible migration/build. Older public clients should fail closed under restricted RLS. Do not restore public SELECT/search or old anonymous signer access automatically. |
| Import transaction fails | Atomic upsert must leave no partial batch. Verify privately against the pre-import counts/ownership baseline; correct input and revalidate before any separately authorized retry. Never delete the directory and start over. |
| OTP/provider failure | Disable production OTP sending using approved secure configuration; keep existing bindings/sessions according to the incident plan. Do not bind candidate emails manually, skip verification, publish fallback credentials, or bypass rate limits. |
| Frontend regression | Use a reviewed compatible prior production build/roll-forward fix while retaining reader-authorized Edge/RLS. A UI rollback alone cannot safely restore an older public access model. |
| Identity/security regression | Stop new claims/sending and restrict education/signing while investigating. Revoke affected reader grants/native sessions through supported scoped controls. Keep evidence and account associations; do not delete users or reset every identity. |
| Confirmed bad data/schema requiring restore | Use the encrypted pre-change backup only under explicit approval, with an assessed restore window and private reconciliation of changes since backup. A blind restore can lose new notes/contacts/verified claims and does not restore Storage bytes. Prefer targeted repair. |

## Operational sequence

1. Record the exact failed commit/deployment, migration and redacted symptom. Preserve private evidence; never capture OTPs/secrets/real message contents in public reports.
2. Keep or place the system in the already approved fail-closed maintenance state. Close old direct signer paths as well as frontend pages. Issued URLs may remain usable until their short TTL expires; rendered pixels cannot be recalled.
3. Disable new OTP sends/claims when implicated. Do not automatically revive revoked grants or reopen reset IDs for first-come claiming. Admin-reviewed recovery must retain its destination and generation checks.
4. Inspect actual current schema/history and private data baselines. Restore service with a compatible reviewed build or targeted roll-forward migration, then run role, data and signed-media regression checks.
5. Verify notes/files/users/contacts counts and verified ownership preservation. Never drop student tables, erase audit history, delete Auth users/PDFs, or overwrite verified_email/auth_user_id as a routine rollback.
6. Reopen only the approved access model after explicit owner authorization and renewed acceptance. Restoring anonymous note access or changing protection is a new security decision requiring separate approval, not a default rollback step.

Rehearse the compatible-build recovery and failed-import transaction behavior with synthetic staging fixtures first. No destructive production test is authorized by this document. Store backups, provider configuration and secret versions in approved private systems; do not put them into Git or the developer report.
