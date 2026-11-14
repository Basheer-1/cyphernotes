# Existing-note watermark migration: safety runbook

Status: **READINESS AUDITED — NO PRODUCTION WRITES AUTHORIZED YET**.

## Live read-only inventory (2026-11-14)
- Production Supabase project: `qwfofzydcypusgylukdr`.
- 7 published notes, 7 ready active renders, 131 indexed WebP pages.
- 7 original PDFs exist in private Storage `notes`, total 3,072,658 bytes.
- 131 page objects exist in private Storage `note-pages`, total 11,158,402 bytes.
- No missing original PDFs or indexed page objects reported.
- `note_renders_note_id_key` enforces UNIQUE(note_id); the existing product therefore cannot stage a parallel render using its current schema.
- Current `note-media` operations deliberately block editing published notes; never call `unpublish`, `reset`, or `removePdf` to change watermarks.

## Required safety gates before any content mutation
1. Run `scripts/verify-production-backup.sh` for a **fresh** complete database/Auth + Storage backup, and preserve the resulting VERIFIED directory offline.
2. Pause concurrent PDF uploads, note publishing, unpublishing and deletion for the migration window.
3. Verify every source PDF's SHA-256 against `note_renders.original_sha256` and verify exact existing object hashes/counts.
4. Use the current PDF.js-based converter on **one PDF** in a local offline workspace; confirm same page count, same order and dimensions within existing rendering rules, WebP MIME, size limits, and legibility. Review first/middle/last pages manually.
5. Produce **new private immutable image object paths** for candidate renders; do not overwrite `<note-id>/<active-render-id>/<page>.webp`. Compare new/old page sets before touching any pointer.
6. Before any production cutover, design and test a minimal additive DB change that allows multiple immutable renders per note. Verify the existing `note-media` manifest/page lookup selects the note's **active render ID** rather than arbitrary render by note ID; otherwise rollback and reader compatibility are broken. Keep the public note URL unchanged.
7. In a restored local environment, exercise concurrent readers, publish switching, rollback, missing-page and partial-upload failures. Do not delete old render objects during cutover. Ensure cutover is atomic per note.
8. Perform the **single-note canary** only after all of the above pass; verify live viewer and ability to revert pointer to old immutable render.
9. Complete the rest serially with per-note validation; preserve originals, old rendered pages and rollback references until reviewed.

## No-go conditions
- No confirmed fresh verified backup; unavailable private original PDF bytes; inability to reproduce current PDF.js renderer; any original SHA mismatch; any missing objects; any failed test or incorrect viewer response.
- Do not change user roles, student identity, note metadata, public URLs, auth, unrelated Storage or existing notes' publication status.

## Important visual limitation
The old CypherNotes text is baked into existing WebP page pixels. Changing the CSS watermark alone does not remove it. A new watermarked page must be generated from an **original PDF**, not from an old WebP.

## Next operational dependency
The connected Supabase tool can inspect SQL metadata but does not expose privileged Storage file download/upload, so it cannot safely perform the private PDF re-render from this session. Use the already verified local backup script and a locally authenticated maintenance workflow (never paste secrets into chat), or add a properly secured administrative migration job after testing. No existing page files should be mutated before then.
