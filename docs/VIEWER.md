# Milestone 5 completion — converted pages, publishing and secure viewing

This document supersedes the earlier draft-only scope in NOTES.md. All work here
belongs to Milestone 5. Milestone 6 has not been started.

## Using the existing uploaded note

1. Stop the old development server and extract the updated project into a fresh
   folder. Run `npm ci` and `npm run dev` with Node 22.13+ (your Node 26 is suitable).
   Keep an existing `.env.local` if you have custom settings. Fresh local installs
   prepare only public development settings and the pinned PDF.js assets.
2. Sign in and open the existing Lecture 1 draft from `/staff`.
3. Click **Convert PDF to pages**. Keep the tab open. The stored PDF is fetched
   with a staff-only 60-second capability and parsed/rendered in your browser.
4. Wait for verification. The render must be **ready**. If conversion was
   interrupted, choose **Reset converted pages** and retry. A verification job
   interrupted by a function timeout can be reset after five minutes.
5. Open **Preview all pages**, review every image, then return, check the review
   acknowledgement and click **Publish note** as an administrator.
6. **Open public viewer** links to `/notes/<note UUID>`. This URL works without
   visitor login only while published. Unpublish returns the note to draft.

The uploaded PDF and catalogue data were preserved. No note was automatically
published, converted or deleted by the developer. Existing PDFs need conversion,
not another upload. The public home/browse redesign is outside this milestone.

## Storage and data model

| Item | Location / rule |
| --- | --- |
| Original PDFs | Existing private `notes` bucket; retained to preserve current uploads |
| Page images | Separate private `note-pages` bucket; WebP only, maximum 1 MiB per object |
| Conversion record | `note_renders`: note, immutable version UUID, source SHA-256, count and state |
| Page manifest | `note_pages`: canonical paths, verified dimensions and byte sizes |
| Published version | `notes.active_render_id`, bound to the same note by a composite foreign key |

Only one conversion record exists per note at a time. Reset removes its images
through the Storage API and then its metadata. A fresh conversion gets a different
version UUID. Original files cannot be removed/replaced while a conversion exists.
Published files must be unpublished before reset/removal.

Normal staff sessions cannot mark a render ready, change publication columns,
update/remove sealed images, or mint arbitrary-duration image URLs. Admins also
use the guarded publishing endpoint; raw REST status updates are denied. The
previous one-argument publication RPC is no longer executable by service_role.
The active two-argument RPC pins the exact render reviewed by the admin.

## Browser conversion

`src/lib/media/convert.ts` dynamically loads pinned PDF.js 6.5.438's compatible
build. Its matching worker, CMaps, fonts, ICC profiles and WASM assets are served
from `/pdfjs/`, copied on install/predev/prebuild. No third-party worker CDN or
Supabase image-transformation service is used. The converter stays mounted while
server actions reserve/upload pages, including cookie-refresh rerenders.

The original is parsed and every page is rendered sequentially to a temporary
canvas. A repeated diagonal CypherNotes watermark is burned into the pixels.
The canvas is encoded as WebP and uploaded directly to private Storage using an
exact-path, non-overwriting signed upload capability. Canvas memory is released
between pages. Cancellation aborts fetches, cancels rendering and destroys the PDF
worker. Unsupported WebP encoders fail with an explicit browser message.

Limits: 20 MiB original, 60 pages, longest image edge 1,600 pixels, 1 MiB per image,
24 MiB total converted images. Encoding tries quality 0.78, 0.60 and 0.45. Complex
or oversized documents must be split into smaller notes. These limits are in code
and server/database checks; changing them requires a capacity/security review.

## Privileged backend and publishing

The `note-media` Supabase Edge Function is the sole image signer and privileged
media mutator. It uses the platform-provided service credential inside Supabase;
no secret/service-role key is requested from the user or stored in the Next app,
public environment example, ZIP or browser bundle.

The gateway's legacy JWT check is disabled deliberately: anonymous visitors need
published-page access and modern publishable keys are not JWTs. The function body
implements authorization itself. Every mutation verifies the supplied user token
with Auth `getUser()` and loads current `staff_members` membership. Draft reads
require owner/admin. Publishing/unpublishing requires admin, with a fresh membership
check before publication. Anonymous methods expose only published manifests and
page-image URLs. No operation accepts an arbitrary bucket/path or signs PDFs.

Finalization claims the conversion, checks the stored original's SHA-256, verifies
all expected contiguous page objects, WebP headers/dimensions, MIME and sizes, and
seals the version. Metadata is written in a batch. Failed verification releases
the claim without marking ready. The SQL publication trigger rejects incomplete
or unverified renders. Database locks/state transitions serialize reset versus
publication, and the exact render ID prevents a stale review from publishing a
replacement. Raw author-provided dimensions or a file-reference row cannot certify
readiness. Admin review remains necessary: a client-generated image is not a
cryptographic proof that its visible content matches the PDF, and this is not a
malware scanner.

Applied migrations:

- `20261108111339_secure_page_viewer.sql`
- `20261108112436_bind_render_publication.sql`

`note-media` is deployed and active (version 2). Its source, import configuration
and an isolated TypeScript check are included under `supabase/functions/note-media`.
Do not reapply these migrations manually to the existing development project.

## Viewer behavior and limits

Public note pages use a safe manifest with page numbers/dimensions, not original
PDF URLs or Storage paths. Each near-visible page asks the server for a signed
URL. The Edge Function rechecks publication and active version, signs **only**
`note-pages` for a fixed **60 seconds**, and sends no-store responses. Neither anon
nor authenticated users have direct Storage SELECT policy for page images; they
cannot use the public key to request longer-lived links themselves.

The browser fetches WebP directly from Storage and paints it on a canvas. It loads
near-visible pages through IntersectionObserver, releases offscreen canvas memory,
reuses a still-valid URL briefly and requests a fresh one on retry/expiry. It never
pre-signs the whole document or polls on an interval. Signed URLs are not passed
through Next.js Image Optimization or a shared CDN response cache.

There is an additional diagonal viewer watermark, no text layer, no PDF iframe,
no print/download controls, disabled dragging/context menu/copy and common
print/save/copy keyboard shortcuts, plus a print stylesheet that hides the reader.
These deter casual copying; they are not DRM. Screenshots, browser inspection,
network capture and copying already-delivered pixels cannot be prevented. A
signed URL can be reused until expiry; unpublishing blocks new URLs, not pixels
already loaded. Image-only notes also have screen-reader/accessibility limits;
page labels and keyboard navigation remain available.

Signed upload tokens last two hours under Supabase's service contract. They are
not read capabilities, but a delayed upload after reset/deletion can leave an
orphan in an old version's directory. It cannot become the active published
version. Operators should reconcile old orphan objects through Storage API after
outstanding upload tokens expire. No scheduled cleanup or paid job was created.

## Free-tier review

The current official allowances reviewed before implementation are 1 GB file
storage, 5 GB uncached plus 5 GB cached egress, and 500,000 Edge Function calls.
The organization remains on Free; no branch, paid service, image-transform plan,
server rendering job or subscription was added. Browser rendering uses the staff
member's device; uploads bypass Vercel Function request-body limits.

Originals and images share the Storage quota. At the application maxima one note
can use about 44 MiB, before orphan/staged objects. Staging is additionally bounded
by 60 objects of at most 1 MiB each; untrusted staff can bypass the client total
limit, but finalization rejects totals above 24 MiB. Failed versions should be
reset promptly. Signing, verification reads and viewing consume requests/bandwidth;
short-lived URLs and disabled image caching trade quota for access expiry. Heavy
reading or repeated conversion can exhaust free allowances. These caps are not a
guarantee of unlimited free use; monitor the project's Usage page before scaling.

Official references:

- https://supabase.com/docs/guides/platform/billing-on-supabase
- https://supabase.com/docs/guides/storage/serving/bandwidth
- https://supabase.com/docs/reference/javascript/file-buckets-createsigneduploadurl
- https://supabase.com/docs/guides/getting-started/api-keys
- https://mozilla.github.io/pdf.js/examples/
- https://vercel.com/docs/functions/limitations

## Verification

Passed:

- ESLint, app TypeScript and isolated Edge Function TypeScript checks.
- Production build, including public reader, private preview and page URL routes.
- Seven auth tests, three note validation tests and two media policy/header tests.
- Real PDF.js conversion of a two-page PDF fixture with a native canvas adapter:
  every page emitted a bounded, decodable WebP; decoded blank-source pixels
  contained the burned-in watermark. This is a renderer test, not a claim of
  authenticated browser end-to-end acceptance.
- All six migrations and the expanded RLS suite in embedded PostgreSQL and hosted
  Supabase. Tests cover owner/peer/anon isolation, raw publication/self-verification
  denial, incomplete render rejection, exact-version publication and reset/publish
  exclusion. Fixtures roll back; actual catalogue, draft and PDF are untouched.
- Production HTTP checks deny anonymous/forged-cookie access to staff pages,
  previews and private page APIs, serve the pinned worker and reject malformed
  public page requests with no-store responses.
- Live anonymous requests to the existing draft's manifest/page/publish/finalize/
  reset methods are denied. The original's public Storage URL is denied, as are
  REST reads of private file/render/page tables.
- Full npm audit reports zero vulnerabilities. The existing Auth advisor warning
  for leaked-password protection remains a documented paid-tier feature.

Remaining acceptance in the user's browser: convert the existing real PDF,
preview every page, publish, test the public link signed out, scroll/lazy load,
retry an expired URL and unpublish. Actual signed-image expiry after waiting
60 seconds and authenticated browser canvas/print behavior have not been claimed
as completed by the Node renderer or anonymous tests.

Commands: `npm run lint`, `npm run typecheck`, `npm run typecheck:edge`,
`npm run test:auth`, `npm run test:notes`, `npm run test:media`,
`npm run test:conversion`, `npm run test:security`, `npm run build`, then
`npm run test:auth:http`. For a read-only hosted negative check, set TEST_DRAFT_ID
and run `node scripts/test-hosted-media.mjs`.
