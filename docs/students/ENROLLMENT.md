# Independent enrollment and safe CSV import

## Establish a trustworthy email association first

Use an authorized university roster with registered email, or an operator-controlled enrollment appointment that independently checks student status/identity against an institution-authorized record. An authenticated university account/approved institutional process is appropriate evidence. Merely knowing an ID, name, public portal result or receiving a code at a self-supplied mailbox is not independent authorization.

The operator records an opaque approval reference (not ID scans or sensitive documents) and prepares a private CSV. A visitor cannot perform this approval or edit the association. Do not collect identity-document copies in this app. University support must handle correction/reassignment requests through the independent process. If no such evidence exists, leave registered_email empty and access disabled.

CSV columns:

| Column | Rule |
|---|---|
| student_id | Required string; trim/uppercase; 1–32 letters, digits or hyphens, beginning with a letter/digit. Leading zeroes preserved |
| student_name | Required approved display name, 1–160 characters, no controls |
| registered_email | Empty for pending enrollment, otherwise canonical lowercase/trimmed syntactically valid email, unique across students |
| department, program | Optional strings, maximum120 characters, no controls |
| semester | Optional integer1–8 |

Do not open/save IDs as numeric spreadsheet cells. Normalization does not remove punctuation or manufacture IDs. Unsupported IDs must be reviewed, not rewritten arbitrarily. Duplicate normalized IDs/emails, missing names and invalid fields fail the entire local validation. Inputs are capped at10MiB and5,000 rows. Keep source CSVs outside the Git checkout (prefer an encrypted local folder).

## Dry-run — no network or credentials

```bash
python3 scripts/import-students.py /private/path/approved-students.csv
```

Only counts and invalid row numbers are printed; never records. The attached IDs/names-only CSV has zero usable email associations and one invalid-name row. Correct it privately before import; do not add guessed emails. `templates/students-template.csv` contains synthetic examples only.

## Import into an isolated, migrated test project

After independent email authorization, set `SUPABASE_SERVICE_ROLE_KEY` privately in the operator environment. Never paste it in command arguments, code, logs or chat. Use the **test project's** key, not production's.

```bash
python3 scripts/import-students.py /private/path/approved-students.csv \
  --apply --project-ref TEST_PROJECT_REF --authorization-ref INDEPENDENT_APPROVAL_REFERENCE
```

Replace capitalized placeholders locally. IDs are primary keys and emails unique. The SQL RPC applies a single batch transaction: it upserts directory metadata, preserves students absent from the file, never deletes students, never reactivates disabled records and refuses a changed/removed existing email association. Any invalid row/conflict rolls back the batch. Existing Auth IDs remain unchanged. An independently reauthorized email change requires revocation and operator review, not another blind CSV import.

The CLI explicitly blocks writes to the known production project unless `--allow-production` is added **after separate owner approval**. That flag is a guard against mistakes, not a substitute for permission. These instructions do not authorize production use.

## Provision Auth accounts without sending mail

```bash
python3 scripts/provision-student-auth.py --project-ref TEST_PROJECT_REF
python3 scripts/provision-student-auth.py --project-ref TEST_PROJECT_REF --apply
```

Both commands require the isolated operator credential; the first only reports pending count. The second processes up to500 pending bindings per run; rerun for more. It reuses matching existing Auth users or creates passwordless Auth users with no password/invitation/mail. It never overwrites staff credentials or deletes an account; binding a staff account is refused. If interrupted after account creation, rerunning finds the existing user and completes binding.

The provisioned Auth user's confirmed-email flag is administrative provisioning, **not proof of ownership**. Reader access still requires the independent directory approval, a successful broker OTP, the verified-identity record, and a live session-specific grant. A direct Auth login alone does not grant notes access.

## Suspension/reassignment

An authorized operator can set `private.approved_students.active=false` and revoke matching `private.student_sessions` grants. Current RLS and Edge checks deny further requests immediately; signed page URLs already issued may remain usable for up to60seconds. Then use the approved Auth administration process to revoke sessions as appropriate. To change registered email or reuse an ID, independently re-authorize, revoke old grants first and perform a reviewed transaction; this release intentionally offers no self-service reassignment. Never update immutable note ownership to enroll a student.
