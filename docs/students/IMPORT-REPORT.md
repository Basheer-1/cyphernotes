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
