import { Suspense } from "react";
import { publicPageMetadata } from "@/lib/seo";
import Link from "next/link";
import {
  getPublicCatalogue,
  getPublishedNotes,
  getNoteFilterFacets,
  publicResult,
} from "@/lib/browse/data";
import {
  browseUrl,
  parseFilters,
  type SearchParams,
  type Filters,
} from "@/lib/browse/filters";
import { DependentFilters } from "@/components/browse/dependent-filters";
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
    ...publicPageMetadata("/browse", "Browse notes", "Search published SMIU notes by department, semester, subject and lecturer."),
    robots: { index: !Object.values(params).some(Boolean), follow: true },
  };
}
async function Results({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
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
  const [catalogue, facets] = await Promise.all([
    publicResult(getPublicCatalogue),
    publicResult(getNoteFilterFacets),
  ]);
  if (!catalogue || !facets) return <BrowseUnavailable />;
  return <DependentFilters filters={filters} departments={catalogue.departments} facets={facets} />;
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

