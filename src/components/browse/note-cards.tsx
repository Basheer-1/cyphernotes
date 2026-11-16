import { Reveal } from "@/components/ui/reveal";
import Link from "next/link";
import { NoteAttribution } from "@/components/content/note-attribution";
import type { PublishedNote } from "@/lib/browse/data";
export function NoteCards({
  notes,
  headingLevel = "h2",
}: {
  notes: PublishedNote[];
  headingLevel?: "h2" | "h3";
}) {
  const Heading = headingLevel;
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {notes.map((note) => (
        <Reveal key={note.id}>
          <article className="glass-panel interactive-card flex h-full flex-col p-6">
            <p className="break-words text-sm text-accent">
              {note.department_name} · {note.subject_code} · Semester{" "}
              {note.semester}
            </p>
            {note.is_sensitive && <span className="mt-3 inline-flex w-fit items-center rounded-full border border-amber-500/40 px-3 py-1 text-xs font-semibold text-amber-500">Verified students only</span>}
            <Heading className="mt-3 break-words text-xl font-semibold">
              <Link
                prefetch={false}
                href={`/notes/${note.id}`}
                className="hover:text-accent"
              >
                {note.title}
              </Link>
            </Heading>
            <p className="mt-3 line-clamp-3 break-words text-sm leading-relaxed text-muted">
              {note.description ||
                "Open these notes in the secure online reader."}
            </p>
            <p className="mt-5 text-sm text-muted">{note.subject_name}</p>
            <NoteAttribution
              lecturerNames={note.lecturer_names}
              contributorName={note.contributor_name}
            />
            {note.tags?.length > 0 && (
              <p className="mt-3 break-words text-xs text-muted">
                Tags: {note.tags.join(" · ")}
              </p>
            )}
            <Link
              prefetch={false}
              href={`/notes/${note.id}`}
              className="mt-auto pt-6 text-sm font-semibold text-accent"
            >
              {note.is_sensitive ? "View protected note" : "Read notes"} <span aria-hidden="true">→</span>
            </Link>
          </article>
        </Reveal>
      ))}
    </div>
  );
}
export function BrowseLoading() {
  return (
    <p role="status" className="glass-panel p-6 text-muted">
      Loading published notes…
    </p>
  );
}
export function BrowseUnavailable() {
  return (
    <div role="status" className="glass-panel p-6">
      <p>Notes are temporarily unavailable.</p>
      <p className="mt-2 text-sm text-muted">
        Please refresh or try again later.
      </p>
    </div>
  );
}
