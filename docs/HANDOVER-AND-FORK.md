# SMIUNotes handover and fork guide

Start with the website. It owns the shared API and deployment configuration. The Android apps consume that API and share the same accounts, catalogue, and permissions.

| Repository | Responsibility | First read |
| --- | --- | --- |
| [Website and backend](https://github.com/Basheer-1/cyphernotes) | Next.js pages and mobile API, Supabase migrations and Edge Functions, admin and publishing workflows | [Website setup](../README.md), [architecture](ONE_ECOSYSTEM.md) |
| [Student Android app](https://github.com/Basheer-1/smiunotes-app) | Flutter student experience, reader, account flows, mentorship and push registration | [App setup and signing](https://github.com/Basheer-1/smiunotes-app#readme) |
| [Contributor Android app](https://github.com/Basheer-1/smiunotes-contributers-app) | Flutter contributor workspace, draft editing, PDF conversion and private preview | [Contributor setup and API routes](https://github.com/Basheer-1/smiunotes-contributers-app#readme) |

Supabase handles identity, Postgres, row-level access policies, and Edge Functions. Cloudflare Turnstile protects supported forms and authentication flows. Private Cloudflare R2 serves media through the application access layer. Vercel hosts Next.js, and Firebase Cloud Messaging delivers native Android push messages.

## Take over the existing deployment

1. Have the current owner grant access to the GitHub repositories, Vercel project, Supabase project, Cloudflare domain, Turnstile and R2, Firebase project, and Android signing or release account as applicable. Record which account owns each service, staging and production project names, billing contacts, and who can release or roll back. Keep this inventory private. Share access using service invitations and approved secret storage.
2. Record the deployed website commit, both Android versions and signing arrangements, applied database migrations, manually applied SQL, deployed Edge Functions, active scheduled jobs, and required configuration names per environment. Check [production](PRODUCTION.md), [R2 operations](R2-CUTOVER-RUNBOOK.md), and the [Android release runbook](https://github.com/Basheer-1/smiunotes-app/blob/main/docs/ANDROID_RELEASE_RUNBOOK.md). Confirm who can restore the database and private media and where the previous signed Android artifacts are retained.
3. On staging, have the new maintainer start the website locally, build both Android apps, and exercise the checks below with approved test accounts. Have the new maintainer explain how they would diagnose a failed login, roll back a web deploy, and produce a signed Android update.
4. After the new maintainer has verified access and recovery, review existing account and automation access with the outgoing owner and rotate shared credentials where needed. Preserve access to the Android signing arrangement required for future updates. Use the [owner guide](OWNER-GUIDE.md) for ongoing operations.

## Build an independent fork

1. Fork the [website](https://github.com/Basheer-1/cyphernotes/fork) and [Student app](https://github.com/Basheer-1/smiunotes-app/fork), clone your forks, and retain the MIT copyright and license notices. Use your own project name, graphics, domain and content. Code licensing does not grant rights to SMIU branding, student records, note content, or third-party assets. Check the contributor repository's licensing separately before reusing its source.
2. Create an isolated Supabase development project and staging domain. Follow the [website local setup](../README.md#local-setup) and [.env.example](../.env.example). Compare the current [migration directory](../supabase/migrations/) with your database migration ledger. Review and apply the tracked migrations in order on the isolated project. The [mentorship SQL](../supabase/mentorship/) and [mobile-push SQL](../supabase/mobile-push/) live outside that migration directory. Review their dependencies and verify each feature in staging. Review files containing production-specific scheduling or endpoints before adapting them to your own environment.
3. Create your own private media buckets and scoped credentials, register your Turnstile hostnames, configure Supabase Auth redirects and mail delivery, and deploy the required [Edge Functions](../supabase/functions/). Keep Edge secrets in Supabase and Next.js server secrets in server configuration. Use synthetic catalogue fixtures and test identities, including a verified account and any staff roles needed to test the workflows.
4. Deploy the website to your own staging URL before pointing Android at it. In the Student app, set `SMIUNOTES_API_BASE` to your HTTPS origin and choose the auth mode described in the app README. Set your own Android application ID and match it in Firebase, app links and relevant backend configuration. Set up your own Firebase project before enabling push, and generate separate signing credentials for your fork. Review app and server host assumptions when changing domains.
5. Run the smoke checks below. If testing push, use staging Firebase and test devices. Once ready, configure independent production services, repeat the checks against the release candidates, and record which commits and signing configuration were shipped.

## First smoke checks

| Flow | Expected behavior |
| --- | --- |
| Guest | Browse published notes and announcements. Protected account actions ask for login. |
| Verified student | Log in, open an allowed note, and use eligible mentorship actions. Check access to a verified-only note with a guest and an eligible test account. |
| Contributor | Create a private draft and preview rendered pages. A second contributor cannot access the draft. Admin approval and publishing happen on the website. |
| Push | With Android permission granted and public preferences enabled, a signed-out test device can receive eligible public announcements. Verify private alerts on the intended signed-in account and recheck account isolation after sign-out. |
| Recovery | Confirm rollback instructions and backups for the site and data. Verify signing and package identity on the actual Android release candidate. |

## Make a first contribution

Read the repository's contributing guide, pick a scoped change, and open a pull request against the relevant repository. Include test results and screenshots for visible changes. If you change an API used by either app, link the affected pull requests and document contract changes, backwards compatibility and deployment order.
