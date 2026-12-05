import { Suspense } from "react";
import { MentorshipContent, type MentorshipSearch } from "./mentorship-content";

export const metadata = { title: "Mentorship", robots: { index: false } };

export default function MentorshipPage({ searchParams }: { searchParams: MentorshipSearch }) {
  return <main className="mx-auto max-w-4xl space-y-5 px-4 py-10">
    <header className="space-y-2"><h1 className="text-4xl font-bold">Mentorship</h1>
      <p>Book a 30-minute, one-to-one session with an SMIU student mentor. All times are Pakistan time.</p></header>
    <Suspense fallback={<p role="status">Loading mentorship…</p>}><MentorshipContent searchParams={searchParams} /></Suspense>
  </main>;
}
