import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getPublishedAttribution } from "@/lib/browse/data";
import { publicMedia } from "@/lib/media/access";
import { SecureViewer } from "@/components/viewer/secure-viewer";
import { LibraryControls } from "@/components/viewer/library-controls";
import { AuthPrompt } from "@/components/auth/auth-prompt";
import { getReader } from "@/lib/students/access";
import { getPublicNoteMetadata } from "@/lib/public-seo-data";
import { publicPageMetadata } from "@/lib/seo";
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const note = await getPublicNoteMetadata(id);
  if (!note) notFound();
  const description = note.description?.trim() || `Read ${note.title} online. Free student-contributed study notes for SMIU students.`;
  return {
    ...publicPageMetadata(`/notes/${id}`, note.title, description),
    robots: { index: true, follow: true },
    referrer: "no-referrer" as const,
  };
}
async function Reader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const manifest = await publicMedia({ op: "manifest", id });
  if (!manifest) notFound();
  const attribution = await getPublishedAttribution(id);
  if (!attribution) notFound();
  const reader = await getReader();
  const state = reader ? await reader.db.from("note_library")
    .select("saved,completed").eq("note_id", id).maybeSingle() : null;
  return <>
    {reader ? <LibraryControls noteId={id} saved={state?.data?.saved ?? false} completed={state?.data?.completed ?? false} /> : <div className="glass-panel mb-5 flex flex-wrap gap-3 p-4"><AuthPrompt label="Bookmark note" /><AuthPrompt label="Track completion" /></div>}
    <SecureViewer id={id} manifest={{ ...manifest, ...attribution }} />
  </>;
}
export default function NotePage(props: { params: Promise<{ id: string }> }) {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-12">
      <Suspense fallback={<p>Loading notes…</p>}>
        <Reader {...props} />
      </Suspense>
    </main>
  );
}

