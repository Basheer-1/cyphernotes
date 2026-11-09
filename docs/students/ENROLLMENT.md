# Roster validation and import

CSV: `student_id,field_code,student_name`. IDs remain strings (including leading zeroes), normalized by trim/uppercase and constrained to1–32 letters/digits/hyphens. Names are approved-directory text,1–160 characters, no controls. Optional field_code is preserved as text, up to64 characters. Optional department/program (120 characters) and semester1–8 remain supported. Duplicate normalized IDs and invalid names fail the whole validation. Email columns with nonempty values are rejected: roster import cannot create, replace or erase a verified email.

The owner explicitly identified physical CSV row1889 (header counts as row1) as an invalid ID. Exclude it with the explicit flag below; exclusions are not applied silently to every future CSV. No name/email is invented. Keep original/private normalized files outside Git. All CSVs except the deliberately synthetic template are ignored by the repository.

```bash
python3 scripts/import-students.py /private/path/student_names.csv --exclude-row 1889
```

Dry-run performs no network requests and needs no credential. The supplied file produced:4,944 validated;1excluded;4,944 awaiting self-registration;0email associations. No student values are printed. See IMPORT-REPORT.md.

After an **isolated** project has all reviewed migrations, an authorized operator may import there:

```bash
python3 scripts/import-students.py /private/path/student_names.csv \
  --exclude-row 1889 --apply --project-ref TEST_PROJECT_REF
```

Set that test project's `SUPABASE_SERVICE_ROLE_KEY` privately in the operator environment. Never include its value in command arguments, source, reports or chat. Production is blocked unless `--allow-production` is separately added after explicit owner approval; the flag is not itself permission. No production import was run.

The service-only import RPC applies an atomic upsert, never deletes missing students, never resets a claim/suspension, and imports only directory/course metadata. New rows have verified_email/email_verified_at empty, account_status unclaimed, and no bound Auth user. Reruns update names/field codes without changing authentication state. Empty email addresses are not manufactured from IDs/field codes.

Do not run the former bulk email pre-provisioning script: `provision-student-auth.py` is intentionally retired. The gated broker lazily provisions/reuses a pending Auth account only after an eligible request, then verifies email OTP before directory binding. Its administrative Auth confirmed-email flag is not treated as Student ID proof or an application reader grant. Interrupted mail delivery/provisioning can leave an unbound Auth user; retries reuse it without resetting credentials. Do not automatically delete such users: an operator must first verify that they are unbound, unused and not staff. Pending challenges expire after5minutes and are pruned on later sends.
