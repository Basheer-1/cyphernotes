# Private roster validation report

Date:9November2026. Validation only; no directory import into any hosted project.

| Item | Result |
|---|---:|
| Input data rows | 4,945 |
| Owner-authorized exclusion | physical CSV row1889 |
| Excluded invalid ID rows | 1 |
| Valid records remaining | 4,944 |
| Remaining duplicate normalized IDs | 0 |
| Remaining invalid names/IDs | 0 |
| Initially imported email associations | 0 |
| Records awaiting mailbox self-verification | 4,944 |
| Production records written | 0 |

Headers:student_id,field_code,student_name. Leading zeroes/string identity and available field_code values are preserved. No name/email was guessed. The invalid source row was excluded during validation; the uploaded source file was not edited. No Student IDs, names, field-code values or personal emails are included in this report, GitHub, test fixtures or public assets.

Command: `python3 scripts/import-students.py PRIVATE_CSV_PATH --exclude-row 1889`.
The actual file path and roster contents are intentionally not committed. Revalidate the exact private file immediately before an approved import. Exclusion row numbers are file-specific; do not apply this exclusion to a different export without checking it privately.

## Production preparation revalidation — no import

Revalidated the same private source on 9 November 2026. Prepared metadata-only RPC payload serialized and read back successfully: 4,944 unique records, zero supplied registered/verified emails, no auth_user_id/status/verification timestamp inputs. Student IDs remain strings; field codes are retained. Original source unchanged. Private payload directory/file modes: 0700/0600. Preparation made no network requests. The reusable copy is a private user artifact, never a Git asset or staging fixture.

- Source SHA-256: `5f62da9d7fe58185de63dea1d77e1cc85c9eed63aadab815e2c841d2ca1732b6`
- Prepared RPC payload SHA-256: `cbf4106b25adbb4ba53e33cab6d087f4bada309a0ebe1606bdc3a8e9ba82b703`
- Payload size: 678,291 bytes.
- Imported real records: 0.

Revalidate/check the exact hash privately immediately before any separately approved import; do not apply row exclusion 1889 to a different export automatically. Existing verified email/Auth/status associations are immutable through the metadata importer. Production destination/migrations/import remain approval-gated; see PRODUCTION-CHECKLIST.md and ROLLBACK.md. Do not use the payload as a SQL fixture or upload it to Brevo as marketing contacts.
