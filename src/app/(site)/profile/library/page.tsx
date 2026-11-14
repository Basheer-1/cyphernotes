import { Suspense } from "react";
import Link from "next/link";
import { requireReader } from "@/lib/students/access";
import { setLibraryFlag } from "./actions";

export const metadata = { title: "My study library", robots: { index: false, follow: false } };

async function Library({searchParams}: {searchParams: Promise<{view?: string}>}) {
  const {view} = await searchParams;
  const selected: "bookmarks" | "completed" = view === "completed" ? "completed" : "bookmarks";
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
    <main className="view-page view-library mx-auto w-full max-w-4xl px-4 py-12">
      <header className="glass-panel p-6 sm:p-8">
        <p className="text-sm text-accent">Your private study progress</p>
        <h1 className="mt-2 text-3xl font-bold">My study library</h1>
        <p className="mt-3 text-muted">Keep notes bookmarked and mark completed reading. Only you can see your list.</p>
      </header>
      <nav aria-label="My Study Library sections" className="mt-6 grid grid-cols-2 gap-3">
        <Link href="/profile/library?view=bookmarks" aria-current={selected==="bookmarks"?"page":undefined}
          className={`flex min-h-14 items-center justify-center rounded-xl border p-4 text-center font-semibold ${selected==="bookmarks"?"border-accent bg-accent/10 text-accent":"border-line text-foreground"}`}>
          Bookmarks ({visible.filter((entry)=>entry.saved).length})
        </Link>
        <Link href="/profile/library?view=completed" aria-current={selected==="completed"?"page":undefined}
          className={`flex min-h-14 items-center justify-center rounded-xl border p-4 text-center font-semibold ${selected==="completed"?"border-accent bg-accent/10 text-accent":"border-line text-foreground"}`}>
          Completed ({visible.filter((entry)=>entry.completed).length})
        </Link>
      </nav>
      <section aria-labelledby="library-section-title" className="mt-6">
        <h2 id="library-section-title" className="mb-4 text-xl font-semibold">
          {selected==="bookmarks"?"Your bookmarked notes":"Your completed notes"}
        </h2>
        {visible.filter((entry)=>selected==="bookmarks"?entry.saved:entry.completed).length===0 ? (
          <div className="glass-panel p-6 text-muted">
            {selected==="bookmarks"?"No bookmarked notes yet.":"No completed notes yet."}{" "}
            <Link href="/browse" className="text-accent underline">Browse notes</Link>
          </div>
        ) : (
          <ul className="space-y-4">
            {visible.filter((entry)=>selected==="bookmarks"?entry.saved:entry.completed).map((entry)=>(
              <li key={entry.note_id} className="glass-panel p-5">
                <Link className="break-words text-lg font-semibold hover:text-accent" href={`/notes/${entry.note_id}`}>
                  {titles.get(entry.note_id)}
                </Link>
                <p className="mt-2 text-xs text-muted">
                  {selected==="bookmarks"?(entry.completed?"Also marked completed":"Bookmarked"):(entry.saved?"Also bookmarked":"Completed")}
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  {(["saved","completed"] as const).map((flag)=>(
                    <form key={flag} action={setLibraryFlag}>
                      <input type="hidden" name="note_id" value={entry.note_id}/>
                      <input type="hidden" name="flag" value={flag}/>
                      <input type="hidden" name="value" value={String(!entry[flag])}/>
                      <button className="min-h-11 rounded-xl border border-line px-4 py-2 text-sm text-accent">
                        {flag==="saved"?(entry.saved?"Remove bookmark":"Bookmark"):(entry.completed?"Mark incomplete":"Mark completed")}
                      </button>
                    </form>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
export default function LibraryPage(props: {searchParams: Promise<{view?:string}>}) {
  return <Suspense fallback={<p role="status" className="p-8 text-muted">Loading library…</p>}><Library {...props} /></Suspense>;
}
