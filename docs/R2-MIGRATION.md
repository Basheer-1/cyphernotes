# Private notes storage migration

Status: implementation prepared; production remains on Supabase until real R2 acceptance passes. Database, Auth, avatars, student cards and payment receipts stay on Supabase. Only original PDFs and rendered WebP pages move.

## Setup

1. Resolve Cloudflare account access. Activate R2 only after reviewing its billing terms. Create a private bucket (example: `smiunotes-media`); do not enable public access or a public custom domain.
2. Create bucket-scoped object read/write credentials. Enter credentials directly into Supabase Edge Function secrets, never into source, browser code or chat: `R2_ACCOUNT_ID`, `R2_MEDIA_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`. Keep `NOTE_STORAGE_PROVIDER=supabase` during setup and copying.
3. Set bucket CORS with exact production origins (add preview origins only if actually needed):

```json
[{"AllowedOrigins":["https://smiunotes.com","https://www.smiunotes.com"],"AllowedMethods":["GET","HEAD","PUT"],"AllowedHeaders":["Content-Type","If-None-Match","Range"],"ExposeHeaders":["Content-Length","Content-Type","ETag"],"MaxAgeSeconds":300}]
```

4. Set Vercel server variable `NOTE_MEDIA_R2_ORIGIN=https://<32-character-account-id>.r2.cloudflarestorage.com`. Deploy the updated `note-media` Edge Function with its `deno.json`, and deploy Next.js. The default provider remains Supabase. Credentials are used only by Edge code; the Next variable contains only the account origin for CSP.

## Copy and verify

Pause note uploads, conversion, publishing, edits and deletions during the final copy and cutover. Visit `/admin/storage` as administrator. Copy each note; the Edge Function preserves Supabase sources, uses create-only R2 writes, and compares SHA-256 for every original and page. Keys preserve their canonical paths beneath `notes/` and `note-pages/` in the single private R2 bucket. Finish or reset incomplete conversions first. Re-run copying after any source changes. An existing different R2 object fails checksum validation and requires investigation; it is never silently overwritten.

The inventory screen lists up to 1,000 notes. Check the database note count separately; paginate the inventory before migrating a project exceeding this limit. Record every note ID, copied count and successful verification. Check totals against all current `note_files`/`note_pages` and storage objects, including unpublished drafts. Do not treat one successful note as a complete migration.

## Activation acceptance

In an isolated test project first, select `NOTE_STORAGE_PROVIDER=r2` and validate real browser uploads, PDF conversion, finalization, publish, reader, unpublish, reset and deletion. Confirm browser CORS/CSP, Content-Length signature compatibility, MIME/size enforcement, PUT replay rejection, expired links, draft/other-contributor/anonymous rejection and public published-page access. The locally tested signing logic is not proof that the provider accepts these requests. Do not switch production until this real-provider check passes.

After final frozen inventory and checksum verification, set production `NOTE_STORAGE_PROVIDER=r2`; smoke-test all published notes and one temporary complete upload/conversion/publish/delete flow, then resume edits. Keep existing viewer traffic budgets until load and cost testing justifies changing them.

## Rollback and retained copies

Supabase files are not deleted by this migration. Before any R2-only writes, switching the provider flag back is sufficient. Once writes/deletions occur on R2, first reconcile current database-referenced objects back to Supabase, including deletions; simply switching back could lose new content or resurrect stale files. There is deliberately no automatic fallback. Retained Supabase copies continue consuming storage until a separate, explicitly verified cleanup.
