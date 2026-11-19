import { Suspense } from "react";
import Link from "next/link";
import { getOwnedNote } from "@/lib/notes/data";
import { getCatalogue } from "@/lib/catalogue/data";
import { getContributorScope, scopedCatalogue, scopeHelp } from "@/lib/notes/contributor-scope";
import { ActionForm } from "@/components/staff/action-form";
import { NoteFields, AttributionFields } from "@/components/staff/fields";
import { PdfConvert } from "@/components/staff/pdf-convert";
import { manageMedia } from "../media-actions";
import { PdfUpload } from "@/components/staff/pdf-upload";
import { invokeNoteMedia } from "@/lib/media/staff-storage";
import {
  updateDraft,
  removePdf,
  deleteDraft,
  updatePublishedAttribution,
} from "../actions";
export const metadata = { title: "Manage note" };
async function Editor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, note, staff } = await getOwnedNote(id);
  const catalogue = await getCatalogue();
  const scope = await getContributorScope(db);
  const options = scopedCatalogue(scope, catalogue.departments, catalogue.subjects);
  const selectedIsAllowed = options.subjects.some(s => s.id === note.subject_id);
  // The Edge function is the authority for object presence for either provider.
  // In particular, existing migrated R2 PDFs have no Supabase Storage row.
  const original = await invokeNoteMedia(db, { op: "original-info", id });
  const object = original?.exists === true;
  const { data: render } = await db
    .from("note_renders")
    .select("id,state,page_count")
    .eq("note_id", id)
    .maybeSingle();
  const editable = note.status === "draft";
  return (
    <div className="space-y-6">
      <section className="glass-panel p-6 sm:p-10">
        <Link href="/staff" className="text-sm text-accent">
          Back to workspace
        </Link>
        <p className="mt-5 text-sm text-accent capitalize">{note.status}{note.is_sensitive ? " · Verified students only" : " · Public reading"}</p>
        <h1 className="mt-2 break-words font-heading text-3xl font-bold">
          {note.title}
        </h1>
        <div className="mt-6">
          {editable && selectedIsAllowed ? (
            <ActionForm action={updateDraft} label="Save details">
              <input type="hidden" name="id" value={id} />
              <p className="mb-4 rounded-xl border border-line p-3 text-sm text-muted">{scopeHelp(scope)}</p>
              <NoteFields {...options} note={note} />
            </ActionForm>
          ) : editable ? (
            <p className="rounded-xl border border-line p-4 text-sm text-muted">{scopeHelp(scope)} This draft belongs to a different or unassigned semester. Ask an administrator to update your semester or resolve the draft subject before editing.</p>
          ) : (staff.role === "admin" || staff.role === "university_admin") ? (
            <ActionForm
              action={updatePublishedAttribution}
              label="Save public credits"
            >
              <input type="hidden" name="id" value={id} />
              <AttributionFields note={note} />
            </ActionForm>
          ) : (
            <p className="text-muted">
              Published notes are read-only here. Ask an administrator to
              correct public credits.
            </p>
          )}
        </div>
      </section>
      <section className="glass-panel p-6 sm:p-10">
        <h2 className="font-heading text-xl font-semibold">Step 2 · Prepare PDF pages</h2>
        {object ? (
          <div className="mt-4 space-y-5">
            <p className="text-muted">
              <span className="font-semibold text-emerald-500">✓ PDF uploaded successfully.</span>{" "}
              Your original stays private. Readers see only protected watermarked page images.
            </p>
            {editable && (!render || render.state === "uploading") && (
              <PdfConvert id={id} />
            )}
            {editable && (
              <details className="rounded-xl border border-line p-4">
                <summary className="cursor-pointer text-sm text-muted">Need to replace your uploaded PDF?</summary>
                <p className="my-3 text-sm text-muted">
                  Only remove the PDF if you uploaded the wrong file. This does not publish anything.
                </p>
                <ActionForm
                  action={removePdf}
                  label="Remove uploaded PDF"
                  confirm="Remove the uploaded PDF? You will need to upload it again."
                >
                  <input type="hidden" name="id" value={id} />
                </ActionForm>
              </details>
            )}
          </div>
        ) : (
          <>
            <p className="mt-4 text-muted">
              No PDF found. If you just uploaded one, refresh before retrying.
            </p>
            {editable && <PdfUpload id={id} />}
          </>
        )}
      </section>
      <section className="glass-panel p-6 sm:p-10">
        <h2 className="font-heading text-xl font-semibold">
          Step 3 · Review and publish
        </h2>
        <p className="my-4 text-muted">
          {render?.state==="ready"
            ? `✓ ${render.page_count} pages prepared. Preview every page below before publication.`
            : render?.state==="uploading"
              ? `Conversion not finished yet (${render.page_count} pages expected). If interrupted, reset below and prepare again.`
              : "First prepare your PDF pages in Step 2 above. This section will unlock once conversion finishes."}
        </p>
        {render?.state === "ready" && (
          <Link
            href={`/staff/notes/${id}/preview`}
            className="mb-5 inline-flex min-h-11 items-center rounded-xl bg-accent-fill px-5 py-3 font-semibold text-white"
          >
            Review pages before publishing →
          </Link>
        )}
        {editable && render && (
          <details className="mt-5 rounded-xl border border-line p-4">
            <summary className="cursor-pointer text-sm text-muted">Conversion interrupted or incorrect? Reset prepared pages</summary>
            <p className="mt-3 text-sm text-muted">Only use this if conversion failed or you need to start again. Your original PDF is kept.</p>
          <ActionForm
            action={manageMedia}
            label="Reset converted pages"
            confirm="Remove converted pages and start again? The original PDF is kept."
          >
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="op" value="reset" />
          </ActionForm>
          </details>
        )}
        {editable && render?.state === "ready" && staff.role !== "admin" && staff.role !== "university_admin" && (
          <p className="mt-4 rounded-xl border border-line p-4 text-sm text-muted">After reviewing your pages, your draft is ready for admin approval. An administrator will publish it.</p>
        )}
        {(staff.role === "admin" || staff.role === "university_admin") &&
          ((editable && render?.state === "ready") || !editable) && (
            <div className="mt-5">
              <ActionForm
                action={manageMedia}
                label={editable ? "Publish note" : "Unpublish note"}
                confirm={
                  editable
                    ? "Publish these reviewed page images for visitors?"
                    : "Return this note to a private draft? Existing page links can last up to 60 seconds."
                }
              >
                <input
                  type="hidden"
                  name="render_id"
                  value={render?.id ?? ""}
                />
                {editable && (
                  <label className="flex items-start gap-3 text-sm">
                    <input
                      type="checkbox"
                      name="reviewed"
                      required
                      className="mt-1"
                    />
                    I reviewed every converted page and approve publishing with the selected student-access restriction.
                  </label>
                )}
                <input type="hidden" name="id" value={id} />
                <input
                  type="hidden"
                  name="op"
                  value={editable ? "publish" : "unpublish"}
                />
              </ActionForm>
            </div>
          )}
        {!editable && (
          <Link href={`/notes/${id}`} className="mt-5 inline-block text-accent">
            Open public viewer
          </Link>
        )}
      </section>
      {editable && (
        <section className="glass-panel p-6 sm:p-10">
          <h2 className="mb-4 font-heading text-xl font-semibold">
            Delete draft
          </h2>
          <ActionForm
            action={deleteDraft}
            label="Delete draft and PDF"
            confirm="Permanently delete this draft and its PDF? This cannot be undone."
          >
            <input type="hidden" name="id" value={id} />
          </ActionForm>
        </section>
      )}
    </div>
  );
}
export default function NoteEditorPage(props: {
  params: Promise<{ id: string }>;
}) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-16">
      <Suspense fallback={<p>Loading note…</p>}>
        <Editor {...props} />
      </Suspense>
    </main>
  );
}
