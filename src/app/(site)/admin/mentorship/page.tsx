import Link from "next/link";
import { Suspense } from "react";
import { MentorshipContent, type MentorshipSearch } from "../../mentorship/mentorship-content";

export const metadata = { title: "Manage mentorship", robots: { index: false } };

export default function AdminMentorshipPage({ searchParams }: { searchParams: MentorshipSearch }) {
  return <main className="mx-auto max-w-4xl space-y-5 px-4 py-10">
    <Link href="/admin" className="text-accent">← Admin dashboard</Link>
    <h1 className="text-4xl font-bold">Manage mentorship</h1>
    <Suspense fallback={<p role="status">Checking admin access…</p>}>
      <MentorshipContent searchParams={searchParams} admin />
    </Suspense>
  </main>;
}
