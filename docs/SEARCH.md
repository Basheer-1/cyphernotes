# Milestone 7 — PostgreSQL full-text search

The user approved continuation after Milestone 6 review fixes. The original plan
assigns search to Milestone 7, Contact/static pages to Milestone 8, and deployment
to Milestone 9. Milestone 6's basic substring search was a starting point; this
milestone replaces it with full-text search. It does not begin static pages or
deployment work.

## What changed

Search `/browse?q=...` covers note titles, descriptions (the existing summary
field), tags, subject names and course codes. Existing department/semester/subject
filters, page size, responsive glass cards and secure reader links remain.

| Query | Meaning |
| --- | --- |
| `loops` | English word matching/stemming, including `loop` |
| `programming loops` | Both words, including matches across subject and note fields |
| `"loop patterns"` | Phrase search |
| `iteration OR homework` | Either term |
| `loops -homework` | Include loops and exclude homework |
| `CS101` | Course code |

This is word-based search, not arbitrary substrings or typo correction. English
stemming and stop words apply; a query containing only stop words or punctuation
returns no matches. Blank queries still browse all published notes. Quoted web
search and OR/exclusion are intentional syntax. No raw SQL or PostgREST filter
strings are constructed. Queries are capped at 100 characters in app and SQL.
The English parser also tokenizes supported non-English text but there is no
translation, language detection or language-specific ranking beyond English.

Best match is the default sort. Title and course-code matches have weight A;
tags and subject names B; descriptions C. PostgreSQL `ts_rank_cd` ranks matches.
Updated time then UUID break ties deterministically. Empty-query Best match uses
updated time, preserving the latest-notes homepage behavior. Recent and Title
sorts remain available; pagination URLs preserve explicit sort and all filters.

## Tags

Staff can enter comma-separated tags in new/edit draft forms. The application
trims them, lowercases them and removes duplicates/empty entries. Up to eight tags
of 32 characters are permitted, with a 270-character raw-input cap. Control
characters are rejected. PostgreSQL independently checks array dimensions, count,
non-null tags, length, trimming and comma/control-character restrictions. Database
clients need not lowercase/deduplicate, but cannot bypass size/content bounds.
Tags appear as escaped text on public cards only after publication. They are
metadata, not extracted PDF content. PDFs and converted images are unchanged.

The atomic `create_note_draft` RPC now takes optional `p_tags`; three-argument
callers remain compatible through its default empty array. The superseded
three-argument overload is removed so PostgREST has no ambiguous resolution.
Existing notes start with empty tags and can be updated through the draft flow.

## Database design and security

Migration `20261108140404_full_text_note_search.sql`:

- Adds bounded `notes.tags` and a derived weighted `notes.search_vector`.
- Uses a partial GIN index only for published notes with an active render.
- Replaces `browse_published_notes` with an invoker-rights function using
  `websearch_to_tsquery('english', ...)`, `@@`, ranking and a fixed 12-row cap.
- Returns only explicit public metadata, counts and tags. It never returns the
  vector, author identity, original paths, page manifests or signing URLs.
- Always filters published status/active render, even for admin callers. RLS
  applies to every join. Private clients/cookies are not used for public search.
- Grants authenticated INSERT/UPDATE only for the new tags column; no client can
  directly alter the derived vector, publication state or active render pointer.
  Existing ownership, admin membership and private Storage policies are retained.

The private `build_note_search` and `refresh_subject_search` trigger functions
are SECURITY DEFINER with a fixed empty search path and no public/anon/authenticated
EXECUTE grant. These are not exposed RPCs. They only derive vectors from the
current note and public course metadata; they never change ownership, publication
or media pointers. A course row SHARE lock serializes derivation with renames.
Course name/code changes refresh dependent notes, including drafts owned by other
contributors, so indexing cannot depend on the editing administrator's RLS slice.
Concurrent course and note edits can encounter a PostgreSQL deadlock retry; retry
the save if that occurs. Search-only backfill/refresh preserves editorial update
times after the existing touch trigger. Normal editorial updates still touch time.

A before/after hosted fingerprint confirmed original note IDs, title/description,
subject, publication state, active render and editorial timestamps were preserved.
No account or media changes, automatic publishing, background OCR, external search
service, vector embedding service or new Edge function were introduced.

## Free-tier review and capacity

Reviewed Supabase's [current pricing](https://supabase.com/pricing) and
[billing documentation](https://supabase.com/docs/guides/platform/billing-on-supabase)
on 8 November 2026 (PKT). The Free plan includes 500 MB database size per project.
Native PostgreSQL full-text search uses the existing database; its vectors and
GIN index count toward that allowance. At deployment this project's new index
was 16,384 bytes. This is a current measurement, not a scale/performance guarantee.

Search sends bounded metadata requests; it does not sign/load page images during
browsing. It consumes ordinary database compute/API egress, with no separate paid
search subscription. Existing VIEWER.md Storage/Edge constraints remain. Monitor
database/index size and real query plans before a large catalogue grows toward
its quota. Ranking/counting matching rows and deep OFFSET pagination cost more as
matches grow, despite the index. The planner may prefer a sequential scan for a
tiny table. No paid upgrade was made.

Implementation references: [Supabase full-text search](https://supabase.com/docs/guides/database/full-text-search),
[PostgreSQL text-search controls](https://www.postgresql.org/docs/current/textsearch-controls.html).

## Verification

- ESLint, app TypeScript, Edge-function TypeScript and production build.
- Auth (including real SDK expiry clock trace), note/tag validation, query URL/
  default-sort handling, card escaping, media and real PDF.js conversion tests.
- All eight migrations applied to disposable PGlite; existing RLS suite plus a
  dedicated search suite. Covers stemming, title ranking, phrase/OR/exclusion,
  summary and tags, cross-field matching, course filters, paging/counts, stop
  words, punctuation, draft/admin isolation, safe projection, blocked vector
  writes, inaccessible trigger helpers, renames, timestamp preservation, atomic
  draft tags, invalid tags, peer edit denial and unpublishing. Fixtures roll back.
- Hosted anonymous search and phrase match returned the existing published note;
  no private metadata fields appeared. Migration history matches local filenames.
- Production HTTP public/anonymous/forged-cookie regressions and isolated
  authenticated development/browser tests. Browser tests exercise tag save and
  normalization through the real Server Action, query syntax/relevance forwarding,
  card metadata/tags, mobile layout, login/logout, role/ownership denial and
  hydration/blocking-route logs. These use local upstream fixtures; real search
  matching is tested separately in PostgreSQL and via hosted anonymous reads.
- Full npm audit: zero vulnerabilities. Supabase security advisor retains only
  the existing [leaked-password protection warning](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection),
  with no new database/RLS finding.

Run the README checks. `npm run test:security` includes `supabase/tests/search.sql`.
See DIAGNOSTICS.md for isolated HTTP/Chromium test setup and font-fixture limits.

## Acceptance

1. Search the existing published note by `programming`, course code and
   `"introduction to programming"`; try Best match, Recent and Title.
2. Combine department/semester/subject filters and try a no-match query. Confirm
   query/sort survive copied URLs and Previous/Next when enough notes exist.
3. Add tags such as `revision, loops` to a draft, save, and confirm they remain
   private. After the normal admin preview/publication flow, search those tags.
4. Open a result in the existing watermarked viewer. Check narrow screens and
   dark/light mode. Unpublishing removes fresh public search results/counts.

Stop for Milestone 7 approval. Milestone 8 has not started.
