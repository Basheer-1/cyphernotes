import { requireReader } from "@/lib/students/access";
import { Suspense } from "react";
import Link from "next/link";
import {
  getPublicCatalogue,
  getPublishedNotes,
  publicResult,
} from "@/lib/browse/data";
import {
  browseUrl,
  parseFilters,
  type SearchParams,
  type Filters,
} from "@/lib/browse/filters";
import {
  NoteCards,
  BrowseLoading,
  BrowseUnavailable,
} from "@/components/browse/note-cards";
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  return {
    title: "Browse notes",
    description:
      "Search published SMIU notes by department, semester, subject and lecturer.",
    robots: { index: !Object.values(params).some(Boolean), follow: true },
  };
}
const field =
  "mt-2 w-full rounded-xl border border-line bg-surface-solid px-3 py-3 text-foreground";
async function Results({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireReader();
  const { filters, error } = parseFilters(await searchParams);
  if (error)
    return (
      <div role="alert" className="glass-panel p-6">
        <p>{error}</p>
        <Link href="/browse" className="mt-3 inline-block text-accent">
          Reset filters
        </Link>
      </div>
    );
  return (
    <>
      <div className="mb-6 flex flex-wrap gap-3 text-sm">
        <Link
          href="/browse/subject"
          className="rounded-xl border border-line bg-surface px-4 py-3 text-accent"
        >
          Browse by Subject
        </Link>
        <Link
          href="/browse/lecturer"
          className="rounded-xl border border-accent/20 bg-accent/10 px-4 py-3 text-accent"
        >
          Browse by Lecturer
        </Link>
      </div>
      <Suspense
        fallback={
          <div
            role="status"
            className="glass-panel mb-8 h-[560px] p-6 sm:h-[312px] lg:h-[224px]"
          >
            Loading filters…
          </div>
        }
      >
        <FilterForm filters={filters} />
      </Suspense>
      <p className="mb-5 text-sm text-muted">
        Search full words across titles, descriptions, tags, subjects and
        lecturers. Use quotes for a phrase, OR for alternatives, or -word to
        exclude a word.
      </p>
      <Suspense
        fallback={
          <div className="min-h-80">
            <BrowseLoading />
          </div>
        }
      >
        <MatchingNotes filters={filters} />
      </Suspense>
    </>
  );
}
async function FilterForm({ filters }: { filters: Filters }) {
  const catalogue = await publicResult(getPublicCatalogue);
  if (!catalogue) return <BrowseUnavailable />;
  const subjects = catalogue.subjects.filter(
    (s) =>
      (!filters.department || s.department_id === filters.department) &&
      (!filters.semester || s.semester === Number(filters.semester)),
  );
  const selectedSubject = catalogue.subjects.find(
    (s) => s.id === filters.subject,
  );
  // Preserve a selected incompatible subject so a GET form never silently broadens the query.
  if (selectedSubject && !subjects.some((s) => s.id === selectedSubject.id))
    subjects.push(selectedSubject);
  return (
    <form
      action="/browse"
      method="get"
      className="glass-panel mb-8 grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-3"
      role="search"
      aria-label="Filter published notes"
    >
      <label className="text-sm">
        Search notes
        <input
          className={field}
          type="search"
          name="q"
          defaultValue={filters.q}
          maxLength={100}
          placeholder="Title, summary, tags, subject or lecturer"
        />
      </label>
      <label className="text-sm">
        Department
        <select
          className={field}
          name="department"
          defaultValue={filters.department}
        >
          <option value="">All departments</option>
          {filters.department &&
            !catalogue.departments.some((d) => d.id === filters.department) && (
              <option value={filters.department}>Department unavailable</option>
            )}
          {catalogue.departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm">
        Semester
        <select
          className={field}
          name="semester"
          defaultValue={filters.semester}
        >
          <option value="">All semesters</option>
          {Array.from({ length: 8 }, (_, i) => (
            <option key={i} value={i + 1}>
              Semester {i + 1}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm">
        Subject
        <select className={field} name="subject" defaultValue={filters.subject}>
          <option value="">All subjects</option>
          {filters.subject && !selectedSubject && (
            <option value={filters.subject}>Subject unavailable</option>
          )}
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} — {s.name} (Semester {s.semester})
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm">
        Lecturer
        <select
          className={field}
          name="lecturer"
          defaultValue={filters.lecturer}
        >
          <option value="">All lecturers</option>
          {filters.lecturer &&
            !catalogue.lecturers.includes(filters.lecturer) && (
              <option value={filters.lecturer}>{filters.lecturer}</option>
            )}
          {catalogue.lecturers.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm">
        Sort by
        <select className={field} name="sort" defaultValue={filters.sort}>
          <option value="relevance">Best match</option>
          <option value="recent">Recently updated</option>
          <option value="title">Title A–Z</option>
        </select>
      </label>
      <div className="flex items-end gap-5">
        <button
          type="submit"
          className="min-h-12 rounded-xl bg-accent-fill px-6 py-3 font-semibold text-white"
        >
          Search
        </button>
        <Link href="/browse" className="py-3 text-sm text-accent">
          Clear filters
        </Link>
      </div>
    </form>
  );
}
async function MatchingNotes({ filters }: { filters: Filters }) {
  const notes = await publicResult(() => getPublishedNotes(filters));
  if (!notes) return <BrowseUnavailable />;
  const total = Number(notes[0]?.total_count ?? 0);
  return (
    <>
      <p role="status" className="mb-5 text-sm text-muted">
        {notes.length
          ? `${total} published ${total === 1 ? "note" : "notes"}${filters.q ? ` matching “${filters.q}”` : ""} · Page ${filters.page}`
          : "No published notes found."}
      </p>
      {notes.length ? (
        <NoteCards notes={notes} />
      ) : (
        <div className="glass-panel p-8">
          <h2 className="text-xl font-semibold">No matching notes yet</h2>
          <p className="mt-3 text-muted">
            Try a different search or clear the filters. New notes appear after
            an administrator publishes them.
          </p>
          <Link
            href={browseUrl(filters)}
            className="mt-4 inline-block text-accent"
          >
            Back to first page
          </Link>
        </div>
      )}
      <nav
        aria-label="Results pages"
        className="mt-8 flex items-center justify-between gap-4"
      >
        {filters.page > 1 ? (
          <Link
            href={browseUrl(filters, filters.page - 1)}
            className="glass-panel px-5 py-3"
          >
            Previous page
          </Link>
        ) : (
          <span />
        )}
        {filters.page * 12 < total && (
          <Link
            href={browseUrl(filters, filters.page + 1)}
            className="glass-panel px-5 py-3"
          >
            Next page
          </Link>
        )}
      </nav>
    </>
  );
}
export default function BrowsePage(props: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold sm:text-4xl">Browse notes</h1>
      <p className="mb-8 mt-3 text-muted">
        Find published notes for your SMIU courses.
      </p>
      <Suspense fallback={<BrowseLoading />}>
        <Results {...props} />
      </Suspense>
    </main>
  );
}
