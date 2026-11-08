# Milestone 6 — public discovery

Milestone 7 supersedes the substring-search behavior, sort defaults and seven-
migration count below; see [SEARCH.md](SEARCH.md). Other browse/UI behavior remains.

Approved after the user reported Milestone 5 testing passed, 8 November 2026.
The existing Next.js 16 / TypeScript / Tailwind / Supabase stack and liquid-glass
palette, hero typography, navigation and theme controls are preserved.

## Routes and behavior

| Route | Purpose |
| --- | --- |
| `/` | Original hero with search, browse links and six latest published notes |
| `/browse` | Search and combined filters, 12 notes per page |
| `/browse/semester` | Semesters 1–8 |
| `/browse/department` | Real departments from the catalogue |
| `/browse/subject` | Real subject names/codes with department and semester |
| `/notes/<UUID>` | Existing secure reader; unchanged |

Search matches a literal case-insensitive substring of note title, description,
subject name or course code. It does not perform fuzzy matching or token-based
full-text search. Filters combine with AND. Sort by recently updated or title A–Z;
UUID is the deterministic tie breaker. GET form URLs are shareable and work
without client JavaScript. Submitting filters starts at page 1; pagination
preserves them. Clear filters returns to the full published list.

Forms have visible labels, native controls and focus styles. Cards escape all
stored text; long names wrap and descriptions are clamped. Empty results, loading,
invalid query parameters and backend outages have distinct messages. Repeated
parameters, malformed UUIDs, semesters outside 1–8, searches longer than 100
characters/control characters and invalid sort/page values fail closed.
Removed/unknown catalogue IDs remain visibly selected as unavailable instead of
silently changing the form to All. Conflicting filters deliberately return no
matches. An out-of-range page offers Previous and Back to first page.

## Access and architecture

- `src/lib/browse/data.ts` creates an anonymous publishable-key client with no
  cookies or persisted session. Logged-in administrators see the same public
  discovery results as visitors. Staff catalogue code remains separate.
- `browse_published_notes` is a SQL SECURITY INVOKER function with empty fixed
  search path and explicit EXECUTE grants to anon/authenticated. All joins obey
  existing RLS. It always requires published status and an active render, even
  for an administrator caller. No Storage/RLS policies were broadened.
- The return projection contains public note/course metadata and result count;
  it excludes contributor identity, file paths, render metadata and signing URLs.
  Parameters are typed SQL values. Literal `strpos` matching avoids interpolated
  SQL, wildcard expansion and PostgREST filter injection.
- Next's `connection()` runs under Suspense, before error handling, so metadata
  is request-time, not frozen into the production build. Fetches use no-store
  and a bounded 30-second timeout; outages never masquerade as zero results.
- Reader links disable prefetch. Discovery does not fetch originals, page images,
  viewer manifests or signed URLs. Only opening a reader invokes existing media
  authorization. No new paid service, Storage transforms, extension or Edge
  function was introduced.

## Capacity and tradeoffs

The earlier free-tier review remains applicable (see VIEWER.md). Discovery uses
ordinary database/REST metadata requests; it adds no image egress or signing calls
by itself. No paid upgrade was made. Search is appropriate for the current small
catalogue; substring matching and window counts scan matching published metadata.
Review query plans and traffic before adding an FTS/indexing service. Page size is
clamped to 1–12 at the database boundary, page numbers to 1–9999. The catalogue
selectors/directories load at most 1,000 departments and 1,000 subjects in stable
alphabetical order. Introduce server-paged catalogue controls before exceeding
that scale; directories may include courses without published notes.

No automatic publishing was performed. At implementation verification, the live
Lecture 1 note was a draft with no active render. Public results were correctly
empty. The user's prior Milestone 5 browser acceptance remains recorded as their
report; this observation does not invalidate it.

## Verification

- ESLint, TypeScript, Edge-function TypeScript and optimized production build.
- All existing Auth, note validation, media authorization and real PDF.js/WebP
  conversion regressions, plus four browse tests (validation, encoded URLs,
  pagination reset and safe card rendering).
- Disposable PGlite applies all seven migrations. SQL tests cover anonymous and
  admin draft exclusion, literal punctuation/injection, course/semester filters,
  a 14-note fixture across two pages, total count, stable title order and page cap.
  All test data is rolled back; no live notes are changed by this suite.
- Production HTTP checks cover home, browse and all directories, invalid and
  repeated filters, no-match/out-of-range pages, escaped HTML input, invalid
  directory, protected staff routes, worker delivery and viewer validation.
- Hosted query checks and security advisor review. Existing Auth warning:
  [leaked-password protection disabled](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).
  No new database/RLS advisory. Full npm audit: zero vulnerabilities.

Automated HTTP checks do not certify browser hydration, mobile layout or theme
interaction. Positive card rendering is covered with fixture data and positive
search/pagination with isolated SQL fixtures; live discovery was empty because
its only note was a draft.

## Your acceptance checklist

1. Start the updated project, open Home and try its search and browse links.
2. Check semester, department and subject directories, plus dark/light and narrow
   screen layouts. About/Contact/legal links were implemented later in Milestone 8; see CONTACT.md.
3. If desired, publish a fully converted and previewed draft using the existing
   admin flow. Refresh Home/Browse; find it by title and CS101, then combine course
   filters. Open Read notes and verify the existing watermarked reader.
4. Unpublish it, refresh the public pages and confirm it disappears. Clear filters
   and try a search with no matches. A page already open in a browser can retain
   rendered text until navigation/refresh; new requests check current publication.
5. Report acceptance before further milestone development.

Milestone 6 stops here. No subsequent milestone has started.

### Review correction

Shared note cards now show `Department · Course code · Semester N` at the top,
with subject name below and no duplicate department label. Home and Browse use
the same renderer. Unit markup assertions and isolated Chromium checks cover both
placements, escaping and narrow-screen overflow. See DIAGNOSTICS.md for the five
staff-route request-time fixes and full review verification.
