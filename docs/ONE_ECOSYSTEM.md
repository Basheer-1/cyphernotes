# SMIUNotes — One Ecosystem (Website + Android)

**Canonical public/student contract:** `public/mobile-contract/v1.json`.

## Single source of truth

- **Supabase Auth/PostgreSQL + RLS:** student account, verification, roles, notification preferences, community, study library, and support claims. Never create an independent Android database for these.
- **Cloudflare R2/private storage and signed media:** same ownership, same access checks from server-side APIs.
- **Next.js business rules and versioned `/api/mobile/v1` routes:** common permissions, validation, metadata, payment review, and API responses.
- **Two interfaces:** responsive web UI in Next.js and native Material/Flutter UI on Android. A shared backend does not mean the same UI source code.

## What updates without rebuilding the APK

Published notes, University Updates, public contributors, community content, owned bookmarks/completed flags, profile/verification status, support payment methods, notification preferences, and other **already supported** API-backed content reflect the live server after the app refetches them. Do not cache account-owned data across sign-out.

## What requires coordinated deployment

A new student-facing action, API field required by Flutter, or a new screen/interactive component requires work in **both repos**. The change checklist is:

1. Implement canonical validation, RLS and response shape in the website backend; keep backward compatibility for installed Android versions.
2. Add/change the feature and route in `public/mobile-contract/v1.json`, increment `revision`, and document any breaking response change behind a new API version.
3. Update native Flutter UI/services; mirror the supported feature in `smiunotes-app/config/mobile-contract-v1.json` **after** implementing and testing it.
4. Run website tests, Android widget/tests, privacy/RLS checks, guest vs signed-in paths and real-device QA for sensitive actions.
5. Publish backend changes first **only if backward-compatible**. Ship the Android release separately, with owner approval and appropriate signing.
6. Never equate a WebView, placeholder, or automatically passing manifest with full native parity.

## Automatic guardrails

- Website CI: `node scripts/check-mobile-contract.mjs` inventories every external `/api/mobile/v1` route and validates the manifest.
- Android CI: `node scripts/check-ecosystem-contract.mjs` and its regression tests validate supported capabilities and privacy policies.
- Nightly Android sync workflow: checks `https://smiunotes.com/mobile-contract/v1.json` against Android's pinned capabilities. A new website feature/endpoint or incompatible permission policy makes CI fail, visibly identifying the drift.
- No cross-repository write token is necessary; the workflow **alerts** but does not silently rewrite native widgets, merge PRs, or publish APKs.

## Boundaries

Consumer Android excludes Admin, Contributor, and University Updates Editor management tools. Roles and verification remain server-controlled. Essential/security alerts cannot be switched off; new-note broadcast push stays disabled. Never include private students, secrets, bank receipts, or per-user data in the public capability manifest.

**Release rule:** User-facing website/API changes that affect the app are not complete until both web and Android compatibility tests are green. Installed app versions must not break when the backend is updated.
