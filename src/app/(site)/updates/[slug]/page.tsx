import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { publicPageMetadata } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";
import { UPDATE_SELECT, categoryLabels, streamLabels, sourceLabels, dateDisplay, trustedSourceUrl, isUpdateExpired, getUpdateDeadlineState, deadlineBadgeClasses, deadlineBadgeLabels, type UniversityUpdate } from "@/lib/updates/types";
type Props = { params: Promise<{slug:string}> };
export async function generateMetadata({params}: Props): Promise<Metadata> {
  const {slug} = await params;
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return {title:"University updates"};
  const db = await createClient();
  const {data} = await db.from("university_updates").select("title,summary").eq("slug",slug).eq("status","published").maybeSingle();
  return data ? publicPageMetadata(`/updates/${slug}`, `${data.title} | SMIU Updates`, data.summary) : {title:"Update not found",robots:{index:false,follow:false}};
}
async function Article({params}: Props) {
  await connection(); // Expired/active badge must use request-time date.
  const {slug}=await params;
  if(!/^[a-z0-9-]{1,120}$/.test(slug)) notFound();
  const db=await createClient();
  const {data,error}=await db.from("university_updates").select(UPDATE_SELECT)
    .eq("slug",slug).eq("status","published").maybeSingle();
  if(error) throw new Error("Unable to load this update.");
  if(!data) notFound();
  const update=data as UniversityUpdate;
  const sourceHref=trustedSourceUrl(update.source_url);
  const applicationHref=trustedSourceUrl(update.application_url);
  return <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-16">
    <Link href="/updates" className="text-sm font-semibold text-accent">← All university updates</Link>
    <article className="glass-panel mt-6 p-6 sm:p-12">
      <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
        <span className="rounded-full border border-line px-3 py-1 text-accent">{streamLabels[update.stream]}</span>
        <span className={`rounded-full border px-3 py-1 ${deadlineBadgeClasses[getUpdateDeadlineState(update.deadline_date,update.event_date)]}`}>{deadlineBadgeLabels[getUpdateDeadlineState(update.deadline_date,update.event_date)]}</span>
        {update.is_pinned && <span className="rounded-full border border-amber-500/40 px-3 py-1 text-amber-500">Important</span>}
        <span className="text-muted">{categoryLabels[update.category]}</span>
      </div>
      <h1 className="mt-5 break-words font-heading text-3xl font-bold leading-tight sm:text-4xl">{update.title}</h1>
      <p className="mt-5 text-lg leading-8 text-muted">{update.summary}</p>
      <dl className="mt-7 grid gap-4 border-y border-line py-5 text-sm sm:grid-cols-2">
        <div><dt className="text-muted">Published</dt><dd className="mt-1 font-medium">{dateDisplay(update.published_at)}</dd></div>
        <div><dt className="text-muted">Who can read it?</dt><dd className="mt-1 font-medium">Everyone</dd></div>
        {update.event_date && <div><dt className="text-muted">Event / notice date</dt><dd className="mt-1 font-medium">{update.event_date}</dd></div>}
        {update.deadline_date && <div><dt className="text-muted">Deadline</dt><dd className={`mt-1 font-semibold ${isUpdateExpired(update.deadline_date)?"text-rose-500":"text-amber-500"}`}>{update.deadline_date}{isUpdateExpired(update.deadline_date)?" · Expired":""}</dd></div>}
      </dl>
      {update.cover_path && <figure className="mt-8 overflow-hidden rounded-xl border border-line bg-surface-solid"><a href={`/api/updates/image/${update.id}`} target="_blank" rel="noopener noreferrer" aria-label="View full notice image"><img src={`/api/updates/image/${update.id}`} alt={`Full image for ${update.title}`} className="h-auto w-full object-contain" /></a><figcaption className="p-3 text-center text-xs text-muted">Click the image to see its original resolution</figcaption></figure>}
      <div className="mt-8 space-y-5 whitespace-pre-wrap break-words text-base leading-8">{update.body}</div>
      {applicationHref && <div className="mt-10">
        <a href={applicationHref} target="_blank" rel="noopener noreferrer nofollow"
          className="inline-flex min-h-12 items-center justify-center rounded-xl bg-accent-fill px-6 py-3 text-base font-semibold text-white hover:opacity-90">
          Apply Now ↗
        </a>
      </div>}
      {(sourceHref || update.source_label) && <section className="mt-10 rounded-xl border border-line bg-surface-solid p-5">
        <h2 className="font-semibold">Where this update came from</h2>
        {update.source_label && <p className="mt-2 text-sm text-muted">Reported by: {update.source_label} · {sourceLabels[update.source_type]}</p>}
        {sourceHref && <a href={sourceHref} target="_blank" rel="noopener noreferrer nofollow" className="mt-3 inline-flex min-h-11 items-center break-all text-sm font-medium text-accent underline">Open original source ↗</a>}
        {update.source_type==="community_report" && <p className="mt-2 text-xs text-amber-500">Community-submitted information. Not an official university statement.</p>}
      </section>}
      {isUpdateExpired(update.deadline_date) && <p className="mt-6 rounded-xl border border-amber-500/40 p-4 text-sm text-amber-500">This notice is expired and remains available for reference. Do not assume any application, event or deadline is still open.</p>}
      <p className="mt-8 text-xs text-muted">This is an independent student-maintained archive, not an official SMIU communication channel. When details change, the university&apos;s primary notice takes precedence.</p>
    </article>
    <div className="mt-7"><Link href="/updates" className="text-sm font-medium text-accent">← Back to all updates</Link></div>
  </main>;
}
export default function UpdateArticlePage(props:Props) {
  return <Suspense fallback={<p role="status" className="p-10 text-center text-muted">Loading notice…</p>}><Article {...props}/></Suspense>;
}
