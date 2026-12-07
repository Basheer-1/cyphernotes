import { Reveal } from "@/components/ui/reveal";
import { SearchSuggestions } from "@/components/ui/search-suggestions";
import { getReader } from "@/lib/students/access";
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
import { VerificationWelcome } from "@/components/students/verification-welcome";

import { publicPageMetadata } from "@/lib/seo";
export const metadata = publicPageMetadata("/", "Free Notes for SMIU Students", "Free student-contributed notes for SMIU, organized by semester, department, subject and lecturer. An independent project for easier course revision.");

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
  const reader = await getReader();
  // Verification is separate from email OTP. Query the current, private
  // session status on every visit; never cache student identity information.
  const verification = reader
    ? await reader.db.rpc("student_verification_status")
    : null;
  const status = !verification?.error && verification?.data
    ? (verification.data as {
        status: string;
        expires_at: string | null;
      })
    : null;
  const notificationResult = reader ? await reader.db.rpc("my_member_notifications") : null;
  const approvalNotification = !notificationResult?.error
    ? (notificationResult?.data?.items as Array<{id:string;category:string;title:string;read_at:string|null}> | undefined)?.find(n=>n.category==="verification" && n.title==="Student ID verified" && !n.read_at)
    : undefined;
  const needsVerification =
    status?.status === "pending" || status?.status === "submitted";
  const deadline = status?.expires_at
    ? new Date(status.expires_at).toLocaleString("en-PK", {
        timeZone: "Asia/Karachi",
        dateStyle: "medium",
        timeStyle: "short",
      })
    : null;
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 sm:py-28">
      {approvalNotification && <VerificationWelcome notificationId={approvalNotification.id} />}
      <p className="mx-auto mb-6 max-w-3xl text-center text-sm font-medium text-accent">
        {reader?.name
          ? `Assalamu Alaikum, ${reader.name}!`
          : "Welcome to SMIU Notes."}
      </p>
      {needsVerification && (
        <section
          aria-labelledby="student-verification-reminder"
          role="status"
          className="glass-panel mx-auto mb-8 max-w-3xl border border-amber-500/50 p-5 sm:p-6"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <h2 id="student-verification-reminder" className="text-lg font-semibold">
                {status?.status === "submitted"
                  ? "Your Student Card is under review"
                  : "Your Student ID is not verified yet"}
              </h2>
              <p className="text-sm leading-relaxed text-muted">
                {status?.status === "submitted"
                  ? "Your card was received. An administrator still needs to approve your identity."
                  : "Please verify your Student ID by uploading your Student Card. Email OTP alone does not verify your student identity."}
              </p>
              {deadline && (
                <p className="text-sm font-medium">
                  Provisional account access ends: {deadline} (Pakistan time).
                </p>
              )}
              <p className="text-xs text-muted">
                You can continue browsing for now, but unverified access expires after 72 hours.
              </p>
            </div>
            <Link
              href="/profile/verification"
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-accent-fill px-5 py-3 text-sm font-semibold text-white"
            >
              {status?.status === "submitted" ? "View review status" : "Verify now"}
            </Link>
          </div>
        </section>
      )}
      <section aria-labelledby="home-heading" className="glass-panel mx-auto max-w-5xl px-6 py-9 sm:px-10 sm:py-12">
        <h1 id="home-heading" className="max-w-[18ch] text-balance font-heading text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
          Course notes for SMIU students
        </h1>
        <p className="mt-3 max-w-xl text-base leading-relaxed text-muted">
          Search by course code or browse notes by department, semester, lecturer, or subject.
        </p>
          <form
            action="/browse"
            method="get"
            role="search"
            className="mt-6 flex max-w-2xl flex-col gap-3 sm:flex-row"
          >
            <label htmlFor="home-search" className="sr-only">
              Search published notes
            </label>
            <SearchSuggestions kind="notes" id="home-search"
              className="min-h-12 w-full min-w-0 rounded-xl border border-line bg-surface-solid px-4"
              placeholder="Search notes or course codes…" />
            <button
              type="submit"
              className="min-h-12 rounded-xl bg-accent-fill px-6 py-3 font-semibold text-white"
            >
              Search
            </button>
          </form>
        <nav aria-label="Browse notes" className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1">
          <Link href="/browse" className="inline-flex min-h-11 items-center font-semibold text-accent">Browse all notes →</Link>
          {siteConfig.browseLinks.map((link) => (
            <Link key={link.href} href={link.href} className="inline-flex min-h-11 items-center text-sm text-muted hover:text-accent">
              {link.label}
            </Link>
          ))}
        </nav>
      </section>
      <Reveal>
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
      </Reveal>
    </main>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<p role="status">Loading study resources…</p>}>
      <HomeContent />
    </Suspense>
  );
}

