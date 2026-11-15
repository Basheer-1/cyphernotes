"use client";

import Link from "next/link";

export default function ReaderError({ reset }: { reset: () => void }) {
  return <main className="mx-auto w-full max-w-4xl px-4 py-12">
    <section className="glass-panel p-7" role="alert">
      <h1 className="text-2xl font-bold">The reader is temporarily unavailable</h1>
      <p className="mt-3 text-muted">The service may be busy. Please wait a minute and try again.</p>
      <button type="button" onClick={reset} className="mt-5 min-h-11 rounded-xl bg-accent-fill px-5 py-3 text-white">Try again</button>
      <Link href="/browse" className="ml-5 inline-flex min-h-11 items-center text-accent">Browse notes</Link>
    </section>
  </main>;
}
