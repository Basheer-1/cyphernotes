# SMIU Notes — Private R2 cutover and rollback runbook

## Current state / safeguards

- Cloudflare bucket: `smiunotes-media`; keep **public access disabled**.
- Production Supabase project: `qwfofzydcypusgylukdr`.
- Primary storage remains Supabase until the owner updates the Edge Function secret `NOTE_STORAGE_PROVIDER` from `supabase` to `r2`.
- R2 S3 credentials remain exclusively in Supabase Edge Function secrets.
- Production baseline at 2026-11-15: **7 notes, 7 original PDFs, 131 WebP pages** (138 objects). All 138 copies have passed the owner-triggered read-only SHA-256 audit.
- Source Supabase Storage objects MUST remain intact for recovery. Do not remove the source buckets or switch DNS.

## Required acceptance before switching

1. Open `/admin/storage`, verify current provider is `supabase` and R2 is configured.
2. Run **R2 real-note reader canary**, using a published note and a private draft. Confirm browser GET/CORS, PDF header, WebP decode and dimensions all pass.
3. Repeat the read-only **Verify all R2 copies** audit if any note was edited since previous audit. No new notes or uploads until cutover validation finishes.
4. Verify source counts remain 7 PDFs and 131 WebPs and there are zero incomplete renders.
5. Ensure the production application build is Ready with the provider-neutral PDF upload, WebP converter and editor.
6. Confirm `NOTE_STORAGE_PROVIDER` is a Supabase **Edge Function secret**, not a Vercel variable; its value controls the active media provider. Do not expose credentials or secret values in tickets/logs.

## Cutover — only after all acceptance passes

1. Pause uploads, resets, deletions, publication changes and conversion operations.
2. Keep Supabase originals and database backups intact.
3. The owner updates only `NOTE_STORAGE_PROVIDER=r2` in Supabase Edge Function secrets. **Do not delete or rotate any of the four R2 credentials.**
4. Confirm `/admin/storage` now reports provider `r2`.
5. Verify a public published note in an incognito browser, including multiple WebP pages; verify a private draft preview as admin. Test mobile.
6. Verify uploader/editor permissions and one small test draft PDF upload + WebP conversion + private preview. Do not publish dummy test content; remove the test draft after verification.
7. If any step fails, stop uploads/edits immediately. Return the secret to `supabase` **only if no new R2-only objects were created**. If new R2-only data exists, copy/hash-verify it back to Supabase before rollback or it will be invisible.
8. Keep Supabase source objects for at least the post-cutover observation/rollback window; deleting source objects forfeits straightforward rollback.

## Important rollback limitation

During the R2-primary phase, newly uploaded note media is not automatically mirrored to Supabase. Changing `NOTE_STORAGE_PROVIDER` back to `supabase` without first reconciling new R2 uploads can make new notes appear unavailable. A complete bidirectional backup/mirroring policy requires separate acceptance and is not implied by the 138-object historical migration.

## Security

- Reader links expire within 60 seconds; enforce authentication/authorization inside `note-media`.
- Never enable `r2.dev` public access or a public custom domain for private notes.
- Keep per-bucket CORS restricted to `https://smiunotes.com` and `https://www.smiunotes.com`.
- Never send raw R2 access keys, secret access keys or Supabase service role keys to clients.
- R2 object versions, deleted media and future uploads need their own ongoing backup/retention policy.
