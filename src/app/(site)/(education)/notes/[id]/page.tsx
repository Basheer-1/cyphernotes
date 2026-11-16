import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getPublishedAttribution } from "@/lib/browse/data";
import { publicMedia } from "@/lib/media/access";
import { SecureViewer } from "@/components/viewer/secure-viewer";
import { LibraryControls } from "@/components/viewer/library-controls";
import { AuthPrompt } from "@/components/auth/auth-prompt";
import { getReader } from "@/lib/students/access";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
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
  // Catalogue/title/description are intentionally public. The actual
  // manifest and page URL signing MUST NOT be requested before card verification.
  const metadata = await getPublicNoteMetadata(id);
  if (!metadata) notFound();
  const reader = await getReader();
  if (metadata.is_sensitive) {
    const db = await createClient();
    const { data: auth } = await db.auth.getUser();
    const verified = auth.user
      ? await db.rpc("can_read_sensitive_notes")
      : null;
    if (!auth.user || verified?.error || verified?.data !== true) {
      return (
        <section className="glass-panel space-y-5 p-6 sm:p-10">
          <p className="inline-flex rounded-full border border-amber-500/40 px-3 py-1 text-xs font-semibold text-amber-500">
            Verified students only
          </p>
          <h1 className="break-words font-heading text-2xl font-semibold sm:text-3xl">{metadata.title}</h1>
          {metadata.description && <p className="whitespace-pre-wrap text-muted">{metadata.description}</p>}
          {!auth.user ? (
            <>
              <p className="text-muted">Log in with your SMIU student account to open this protected note. Student Card verification is also required.</p>
              <AuthPrompt
                label="Log in to view this note"
                autoOpen
                description="This note can only be opened by Student Card-verified SMIU students. Sign in to continue."
              />
            </>
          ) : (
            <>
              <p role="alert" className="text-amber-500">
                Your account is not Student Card-verified. You can browse this note,
                but its pages will remain locked until verification is approved.
              </p>
              <Link href="/profile/verification"
                className="inline-flex min-h-11 items-center rounded-xl bg-accent-fill px-5 py-3 font-medium text-white">
                Verify Student Card
              </Link>
            </>
          )}
        </section>
      );
    }
  }
  const manifest = await publicMedia({ op: "manifest", id });
  if (!manifest) notFound();
  const attribution = await getPublishedAttribution(id);
  if (!attribution) notFound();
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

