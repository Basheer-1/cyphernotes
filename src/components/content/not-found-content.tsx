import Link from "next/link";

/** Shared 404 body for unmatched URLs and route-level notFound() calls. */
export function NotFoundContent() {
  return (
    <main
      id="not-found-content"
      className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-4 py-16 sm:px-6 sm:py-24"
    >
      <section
        aria-labelledby="not-found-title"
        className="glass-panel w-full max-w-2xl px-6 py-12 text-center sm:px-12 sm:py-16"
      >
        <p className="mb-4 text-sm font-semibold uppercase tracking-[0.18em] text-accent">
          SMIU Notes · Page not found
        </p>
        <p aria-hidden="true" className="font-heading text-7xl font-bold leading-none tracking-tight text-accent sm:text-8xl">
          404
        </p>
        <h1 id="not-found-title" className="mt-6 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          We couldn&apos;t find that page.
        </h1>
        <p className="mx-auto mt-4 max-w-md text-sm leading-7 text-muted sm:text-base">
          The link may have a typo, or the page may have moved. You can return
          to the homepage and continue exploring your study resources.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-accent-fill px-6 py-3 text-sm font-semibold text-white transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-highlight"
          >
            <span aria-hidden="true">←</span>
            Back to Home
          </Link>
          <Link
            href="/browse"
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-line bg-surface px-6 py-3 text-sm font-semibold text-accent transition-colors hover:border-accent"
          >
            Browse notes
          </Link>
        </div>
      </section>
    </main>
  );
}
