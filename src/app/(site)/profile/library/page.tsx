import { Suspense } from "react";
import Link from "next/link";
import { requireReader } from "@/lib/students/access";
import { setLibraryFlag } from "./actions";

export const metadata = { title: "My study library", robots: { index: false, follow: false } };

async function Library() {
  const { db } = await requireReader();
  const { data: entries, error } = await db.from("note_library")
    .select("note_id,saved,completed,updated_at")
    .order("updated_at", { ascending: false })
    .limit(250);
  if (error) throw new Error("Could not load your library.");
  const ids = (entries ?? []).map((row) => row.note_id);
  const titles = new Map<string,string>();
  if (ids.length) {
    const result = await db.from("notes").select("id,title")
      .in("id", ids).eq("status", "published");
    if (result.error) throw new Error("Could not load note titles.");
    for (const note of result.data ?? []) titles.set(note.id, note.title);
  }
  const visible = (entries ?? []).filter((entry) => titles.has(entry.note_id) && (entry.saved || entry.completed));
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-12">
      <header className="glass-panel p-6 sm:p-8">
        <p className="text-sm text-accent">Your private study progress</p>
        <h1 className="mt-2 text-3xl font-bold">My study library</h1>
        <p className="mt-3 text-muted">Keep notes bookmarked and mark completed reading. Only you can see your list.</p>
      </header>
      {visible.length === 0 ? (
        <div className="glass-panel mt-6 p-6 text-muted">
          Nothing saved yet. <Link href="/browse" className="text-accent underline">Explore notes</Link> to get started.
        </div>
      ) : (
        <ul className="mt-6 space-y-4">
          {visible.map((entry) => (
            <li key={entry.note_id} className="glass-panel p-5">
              <Link className="break-words text-lg font-semibold hover:text-accent" href={`/notes/${entry.note_id}`}>
                {titles.get(entry.note_id)}
              </Link>
              <p className="mt-2 text-xs text-muted">
                {entry.saved ? "Bookmarked" : "Not bookmarked"} · {entry.completed ? "Completed" : "Not completed"}
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                {(["saved", "completed"] as const).map((flag) => {
                  const active = entry[flag];
                  return (
                    <form key={flag} action={setLibraryFlag}>
                      <input type="hidden" name="note_id" value={entry.note_id} />
                      <input type="hidden" name="flag" value={flag} />
                      <input type="hidden" name="value" value={String(!active)} />
                      <button className="min-h-11 rounded-xl border border-line px-4 py-2 text-sm text-accent">
                        {flag === "saved" ? (active ? "Remove bookmark" : "Bookmark") : (active ? "Mark incomplete" : "Mark completed")}
                      </button>
                    </form>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
export default function LibraryPage() {
  return <Suspense fallback={<p role="status" className="p-8 text-muted">Loading library…</p>}><Library /></Suspense>;
}
