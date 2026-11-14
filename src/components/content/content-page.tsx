import Link from "next/link";
import type { ReactNode } from "react";
export function ContentPage({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <main className="view-page view-information mx-auto w-full max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
      <section className="glass-panel p-6 sm:p-10">
        <p className="text-sm font-medium tracking-widest text-accent uppercase">
          SMIU Notes
        </p>
        <h1 className="mt-3 text-3xl font-bold sm:text-4xl">{title}</h1>
        <p className="mt-5 leading-relaxed text-muted">{intro}</p>
        <div className="mt-8 space-y-8 leading-relaxed">{children}</div>
        <Link
          href="/"
          className="mt-10 inline-flex min-h-11 items-center text-sm text-accent"
        >
          Back to SMIU Notes →
        </Link>
      </section>
    </main>
  );
}
