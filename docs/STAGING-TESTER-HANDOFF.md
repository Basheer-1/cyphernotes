# SMIUNotes — tester staging handoff

**Dedicated preview branch:** `kaamil-staging` (based on `main` on 17 November 2026).

**Dedicated Vercel project:** `smiunotes-staging`. Use its branch URL:
https://smiunotes-staging-git-kaamil-staging-muhammadbasheer600-1622.vercel.app

## Safety boundaries

- Staging uses **separate Supabase project** `crnyufertisulscgvfle` with synthetic test records, not production `qwfofzydcypusgylukdr`.
- Do not replace staging configuration with production credentials, service-role keys, payment secrets, R2 keys, or live student records.
- The staging URL is protected by Vercel Authentication; individual email access is granted via Vercel. Do not remove deployment protection.
- `STUDENT_OTP_ENABLED=false`: full login/email tests are **not** enabled until a separate, valid staging-only broker is provisioned. Do not reuse the production broker.
- Staging has reduced fixture data (as of setup: one department, one subject, two notes, three student records and no Updates articles). It is **not** a clone of production.
- Staging DB and production DB migration logs differ. Do not assume every new feature works end to end; test schema migrations on staging first and address incompatibilities safely.
- R2/receipt uploads require separate staging object storage and credentials before stateful upload testing. Do not use production R2 buckets.
- `main` belongs to production. Develop on `kaamil-staging` or short-lived branches; submit PRs. Do not merge into `main` as part of testing.

## Review workflow

1. Make changes on staging branch, run CI, deploy to the staging-only Vercel project.
2. Verify public pages and isolated test data without changing production data.
3. Record what was tested, browser/device, any migrations and known limitations.
4. After tester sign-off, request **owner's explicit production release approval**.
5. Only then can a reviewed PR and migration plan be deployed to main production. Verify backup, smoke tests and rollback option before publishing.

## Access

A Vercel user-scoped deployment protection bypass is configured for the invited tester's email. The tester must use a Vercel account with that same email and open the staging branch URL. Vercel preview access **does not grant GitHub edit permission**. The owner must invite the tester separately as a GitHub repository collaborator if code editing is desired; grant least privilege and keep production deploy rights private.
