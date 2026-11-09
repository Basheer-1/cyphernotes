import { requireReader } from "@/lib/students/access";
import { studentLogout } from "@/app/verify/actions";
import Link from "next/link";
import { Suspense } from "react";
import { getPublishedNotes, publicResult } from "@/lib/browse/data";
import { parseFilters } from "@/lib/browse/filters";
import {
  NoteCards,
  BrowseLoading,
  BrowseUnavailable,
} from "@/components/browse/note-cards";
import { siteConfig } from "@/config/site";

async function LatestNotes() {
  const notes = await publicResult(() =>
    getPublishedNotes(parseFilters({}).filters, 6),
  );
  if (!notes) return <BrowseUnavailable />;
  return notes.length ? (
    <NoteCards notes={notes} headingLevel="h3" />
  ) : (
    <p className="glass-panel p-6 text-muted">
      Published notes will appear here. Check back soon.
    </p>
  );
}

async function HomeContent() {
  const reader = await requireReader();
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 sm:py-28">
      <section
        className="mx-auto mb-8 flex max-w-3xl flex-wrap items-center justify-between gap-4 glass-panel p-5"
        aria-label="Your session"
      >
        <p className="break-words font-medium">
          {reader.name
            ? `Assalamu Alaikum, ${reader.name}!`
            : "Welcome to CypherNotes, staff."}
        </p>
        <div className="flex flex-wrap gap-4">
          <form action={studentLogout}>
            <button className="min-h-11 text-sm text-accent">Sign out</button>
          </form>
          {reader.role === "student" && (
            <form action={studentLogout}>
              <input type="hidden" name="all" value="true" />
              <button className="min-h-11 text-sm text-accent">
                Sign out all devices
              </button>
            </form>
          )}
        </div>
      </section>
      <section className="mx-auto max-w-3xl text-center">
        <div className="glass-panel px-6 py-14 sm:px-12 sm:py-20">
          <p className="mb-5 text-sm font-medium tracking-widest text-accent uppercase">
            {siteConfig.name}
          </p>

          <h1 className="font-heading text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
            Your Notes, <span className="text-accent">Simply</span> Organized.
          </h1>

          <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
            Find the notes you need for your SMIU courses, all in one place.
          </p>

          <div className="mt-10">
            <Link
              href="/browse"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent-fill px-7 py-3 text-sm font-semibold text-white"
            >
              Browse notes
            </Link>
          </div>
        </div>
      </section>
      <section aria-label="Find notes" className="mx-auto mt-10 max-w-3xl">
        <form
          action="/browse"
          method="get"
          role="search"
          className="glass-panel flex flex-col gap-3 p-5 sm:flex-row"
        >
          <label htmlFor="home-search" className="sr-only">
            Search published notes
          </label>
          <input
            id="home-search"
            type="search"
            name="q"
            maxLength={100}
            placeholder="Search notes or course codes…"
            className="min-h-12 min-w-0 flex-1 rounded-xl border border-line bg-surface-solid px-4"
          />
          <button
            type="submit"
            className="min-h-12 rounded-xl bg-accent-fill px-6 py-3 font-semibold text-white"
          >
            Search
          </button>
        </form>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          {siteConfig.browseLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="glass-panel p-5 text-center font-semibold hover:text-accent"
            >
              {link.label}
            </Link>
          ))}
        </div>
      </section>
      <section aria-labelledby="latest-heading" className="mt-16">
        <div className="mb-6 flex items-center justify-between gap-4">
          <h2 id="latest-heading" className="text-2xl font-semibold">
            Latest notes
          </h2>
          <Link href="/browse" className="text-sm text-accent">
            View all notes →
          </Link>
        </div>
        <Suspense
          fallback={
            <div className="min-h-80">
              <BrowseLoading />
            </div>
          }
        >
          <LatestNotes />
        </Suspense>
      </section>
    </main>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<p role="status">Checking your access…</p>}>
      <HomeContent />
    </Suspense>
  );
}
