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
      <Reveal>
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
                className="group inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent-fill px-7 py-3 text-sm font-semibold text-white shadow-sm transition-[transform,box-shadow,background-color] duration-200 ease-out motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-y-0 motion-safe:active:scale-[0.98] hover:shadow-[0_12px_26px_-12px_var(--accent-fill)] focus-visible:ring-2 focus-visible:ring-highlight focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                Browse notes
                <span aria-hidden="true" className="inline-block transition-transform duration-200 motion-safe:group-hover:translate-x-1">→</span>
              </Link>
            </div>
          </div>
        </section>
      </Reveal>
      <Reveal>
        <section aria-label="Find notes" className="mx-auto mt-10 max-w-3xl">
          <form
            action="/browse"
            method="get"
            role="search"
            className="glass-panel glass-form-inset flex flex-col gap-3 sm:flex-row"
          >
            <label htmlFor="home-search" className="sr-only">
              Search published notes
            </label>
            <SearchSuggestions kind="notes" id="home-search"
              className="min-h-12 w-full min-w-0 glass-nested-corner border border-line bg-surface-solid px-4"
              placeholder="Search notes or course codes…" />
            <button
              type="submit"
              className="min-h-12 glass-nested-corner bg-accent-fill px-6 py-3 font-semibold text-white"
            >
              Search
            </button>
          </form>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            {siteConfig.browseLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="glass-panel interactive-card p-5 text-center font-semibold hover:text-accent"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </section>
      </Reveal>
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

