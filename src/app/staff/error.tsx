"use client";
export default function StaffError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-16">
      <section className="glass-panel p-8">
        <h1 className="font-heading text-2xl font-bold">
          Unable to load your workspace
        </h1>
        <p className="mt-4 text-muted">
          Check your connection and try again. If the problem continues, contact
          an administrator.
        </p>
        <button
          onClick={reset}
          className="mt-6 min-h-11 rounded-xl bg-accent-fill px-5 py-3 text-white"
        >
          Try again
        </button>
      </section>
    </main>
  );
}
