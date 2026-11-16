import { Suspense } from "react";
import Link from "next/link";
import { getOwnedNote } from "@/lib/notes/data";
import { getCatalogue } from "@/lib/catalogue/data";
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
          {editable ? (
            <ActionForm action={updateDraft} label="Save details">
              <input type="hidden" name="id" value={id} />
              <NoteFields {...catalogue} note={note} />
            </ActionForm>
          ) : staff.role === "admin" ? (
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
        <h2 className="font-heading text-xl font-semibold">Private PDF</h2>
        {object ? (
          <div className="mt-4 space-y-5">
            <p className="text-muted">
              Original PDF is stored privately. Readers receive page images
              only.
            </p>
            {editable && (!render || render.state === "uploading") && (
              <PdfConvert id={id} />
            )}
            {editable && (
              <ActionForm
                action={removePdf}
                label="Remove PDF"
                confirm="Remove this private PDF? You will need to upload it again."
              >
                <input type="hidden" name="id" value={id} />
              </ActionForm>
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
          Converted pages and publishing
        </h2>
        <p className="my-4 text-muted">
          {render
            ? `${render.page_count} pages · ${render.state}`
            : "Convert the original PDF before publishing."}
        </p>
        {render?.state === "ready" && (
          <Link
            href={`/staff/notes/${id}/preview`}
            className="mb-5 inline-block text-accent"
          >
            Preview all pages
          </Link>
        )}
        {editable && render && (
          <ActionForm
            action={manageMedia}
            label="Reset converted pages"
            confirm="Remove converted pages and start again? The original PDF is kept."
          >
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="op" value="reset" />
          </ActionForm>
        )}
        {staff.role === "admin" &&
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
