import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { publicPageMetadata } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";
import { getUpdatesActor } from "@/lib/updates/auth";
import { UpdateApplyAction } from "@/components/updates/update-apply-action";
import { UPDATE_SELECT, UPDATE_CATEGORIES, categoryLabels, streamLabels, dateDisplay, pakistanToday, getUpdateDeadlineState, deadlineBadgeLabels, deadlineBadgeClasses, type UpdateCategory, type UniversityUpdate, type UpdateStream } from "@/lib/updates/types";

export const metadata = publicPageMetadata("/updates",
  "SMIU Announcements & Student Opportunities",
  "SMIU campus news and student opportunities in one easy-to-search public archive.");
type Params = { q?: string; stream?: string; category?: string; page?: string; sort?: string; deadlineStatus?: string };
const input = "mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-solid px-4 py-2.5 text-sm text-foreground";
function url(filters: Record<string,string>, changes: Record<string,string>) {
  const p = new URLSearchParams({...filters,...changes});
  for (const [key,value] of [...p]) if(!value) p.delete(key);
  return "/updates" + (p.size ? "?" + p.toString() : "");
}
async function Archive({searchParams}:{searchParams:Promise<Params>}) {
  await connection(); // Read current Karachi date only at request time.
  const p = await searchParams;
  const stream: UpdateStream | "" = p.stream==="campus" || p.stream==="opportunities" ? p.stream : "";
  const q = (p.q ?? "").trim().slice(0,120);
  const sort = p.sort==="oldest" ? "oldest" : "latest";
  const category: UpdateCategory | "" = UPDATE_CATEGORIES.includes(p.category as UpdateCategory) ? p.category as UpdateCategory : "";
  const deadlineStatus = ["active","expired","upcoming"].includes(p.deadlineStatus??"") ? p.deadlineStatus! : "";
  const today = pakistanToday();
  const parsed = Number(p.page ?? "1");
  const page = Number.isSafeInteger(parsed) && parsed>0 && parsed<=10000 ? parsed : 1;
  const filters = {stream,category,q,sort:sort==="oldest"?"oldest":"",deadlineStatus};
  const db = await createClient();
  let query = db.from("university_updates").select(UPDATE_SELECT,{count:"exact"})
    .eq("status","published");
  if(stream) query=query.eq("stream",stream);
  if(category) query=query.eq("category",category);
  if(q) query=query.textSearch("search_vector",q,{type:"plain",config:"english"});
  if(deadlineStatus==="expired") query=query.lt("deadline_date",today);
  if(deadlineStatus==="upcoming") query=query.gt("event_date",today)
    .or(`deadline_date.is.null,deadline_date.gte.${today}`);
  if(deadlineStatus==="active") query=query.or(
    `and(or(event_date.is.null,event_date.lte.${today}),or(deadline_date.is.null,deadline_date.gte.${today}))`
  );
  const perPage=12;
  const {data,error,count}=await query.order("is_pinned",{ascending:false})
    .order("published_at",{ascending:sort==="oldest"}).order("id")
    .range((page-1)*perPage,page*perPage-1);
  if(error)throw new Error("Unable to load announcements. Please try again.");
  const updates=(data??[]) as UniversityUpdate[];
  const total=count??0;
  const actor=await getUpdatesActor();
  const hasFilter=Boolean(q||stream||category||deadlineStatus||sort==="oldest");
  return <main className="mx-auto w-full max-w-7xl space-y-7 px-4 py-10 sm:px-6 sm:py-14">
    <header className="glass-panel p-7 sm:p-12">
      <p className="text-xs font-semibold uppercase tracking-widest text-accent">SMIU Notes · Student news desk</p>
      <h1 className="mt-4 max-w-3xl font-heading text-4xl font-bold tracking-tight sm:text-5xl">Announcements</h1>
      <p className="mt-4 max-w-2xl leading-7 text-muted">Missed a WhatsApp announcement? Discover campus news, upcoming deadlines, internships, scholarships and opportunities—even if you joined today.</p>
      <div className="mt-6 flex flex-wrap gap-4">
        <a href="#updates-feed" className="inline-flex min-h-11 items-center rounded-xl bg-accent-fill px-5 py-3 font-semibold text-white">Browse announcements</a>
        {actor?.canEdit && <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-accent" href="/updates/manage">Manage announcements</Link>}
      </div>
      <p className="mt-5 text-xs text-muted">Independent student-maintained archive, not an official SMIU news channel. Check original notices for time-sensitive decisions.</p>
    </header>
    <section aria-label="Choose announcements" className="grid gap-3 sm:grid-cols-2">
      <Link href={url(filters,{stream:"campus",page:""})}
        aria-current={stream==="campus"?"page":undefined}
        className={`glass-panel block rounded-2xl border p-6 transition-colors hover:border-accent ${stream==="campus"?"border-accent":""}`}>
        <div className="flex items-center justify-between"><span className="text-sm font-semibold text-accent">01 / Campus</span><span aria-hidden>↗</span></div>
        <h2 className="mt-3 font-heading text-2xl font-bold">Campus Announcements</h2>
        <p className="mt-2 text-sm leading-6 text-muted">Exam schedules, timetables, university notices, campus events and tech fests.</p>
      </Link>
      <Link href={url(filters,{stream:"opportunities",page:""})}
        aria-current={stream==="opportunities"?"page":undefined}
        className={`glass-panel block rounded-2xl border p-6 transition-colors hover:border-accent ${stream==="opportunities"?"border-accent":""}`}>
        <div className="flex items-center justify-between"><span className="text-sm font-semibold text-accent">02 / Beyond campus</span><span aria-hidden>↗</span></div>
        <h2 className="mt-3 font-heading text-2xl font-bold">Student Opportunities</h2>
        <p className="mt-2 text-sm leading-6 text-muted">Internships, scholarships, government programs, competitions and career opportunities.</p>
      </Link>
    </section>
    <section className="glass-panel p-5 sm:p-7" aria-labelledby="filters-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="filters-title" className="font-heading text-xl font-semibold">Find an announcement</h2>
        {hasFilter && <Link href="/updates" className="text-sm font-semibold text-accent">Clear filters</Link>}
      </div>
      <nav aria-label="Announcement sections" className="mt-4 flex flex-wrap gap-2">
        {([["","All announcements"],["campus","Campus"],["opportunities","Opportunities"]] as const).map(([value,label])=>
          <Link key={value} href={url(filters,{stream:value,page:""})}
            aria-current={stream===value?"page":undefined}
            className={`rounded-full border px-4 py-2 text-sm font-semibold ${stream===value?"border-accent bg-accent-fill text-white":"border-line bg-surface-solid"}`}>{label}</Link>)}
      </nav>
      <form method="get" action="/updates" role="search" className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
        {stream && <input type="hidden" name="stream" value={stream}/>}
        <label className="text-sm font-medium">Search all announcements
          <input className={input} type="search" name="q" maxLength={120} defaultValue={q} placeholder="Exam, internship, CS, timetable…"/>
        </label>
        <label className="text-sm font-medium">Category
          <select className={input} name="category" defaultValue={category}>
            <option value="">All categories</option>
            {UPDATE_CATEGORIES.map(c=><option key={c} value={c}>{categoryLabels[c]}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">Deadline status
          <select className={input} name="deadlineStatus" defaultValue={deadlineStatus}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="expired">Expired</option>
            <option value="upcoming">Upcoming</option>
          </select>
        </label>
        <label className="text-sm font-medium">Sort by
          <select className={input} name="sort" defaultValue={sort}>
            <option value="latest">Newest first</option><option value="oldest">Oldest first</option>
          </select>
        </label>
        <button className="min-h-11 rounded-xl bg-accent-fill px-6 py-2 font-semibold text-white sm:col-span-2 lg:col-span-4">Apply filters</button>
      </form>
    </section>
    <section id="updates-feed" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-2xl font-bold">{stream ? streamLabels[stream] : "Latest announcements"}</h2>
        <p role="status" className="text-sm text-muted">{total} result{total===1?"":"s"}</p>
      </div>
      {updates.length ? <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {updates.map(u=><article key={u.id} className="glass-panel flex h-full flex-col overflow-hidden p-0">
          {u.cover_path && <Link href={`/updates/${u.slug}`} className="block overflow-hidden bg-surface-solid" aria-label={`Read ${u.title}`}><img src={`/api/updates/image/${u.id}`} alt={`Cover for ${u.title}`} loading="lazy" className="aspect-[16/10] w-full object-cover"/></Link>}
          <div className="flex flex-1 flex-col p-6">
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-full border border-line px-3 py-1 text-accent">{streamLabels[u.stream]}</span>
            <span className="rounded-full border border-line px-3 py-1 text-muted">{categoryLabels[u.category]}</span>
            <span className={`rounded-full border px-3 py-1 ${deadlineBadgeClasses[getUpdateDeadlineState(u.deadline_date,u.event_date,today)]}`}>{deadlineBadgeLabels[getUpdateDeadlineState(u.deadline_date,u.event_date,today)]}</span>
            {u.is_pinned && <span className="rounded-full border border-amber-500/40 px-3 py-1 text-amber-500">Important</span>}
            {u.deadline_date && <span className="rounded-full border border-line px-3 py-1 text-muted">Deadline {u.deadline_date}</span>}
          </div>
          <h3 className="mt-5 break-words text-xl font-bold leading-snug"><Link href={`/updates/${u.slug}`} className="hover:text-accent">{u.title}</Link></h3>
          <p className="mt-3 flex-1 text-sm leading-6 text-muted">{u.summary}</p>
          <p className="mt-4 text-xs text-muted">{dateDisplay(u.published_at)}</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Link href={`/updates/${u.slug}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent">Read announcement →</Link>
            <UpdateApplyAction applicationUrl={u.application_url}
              deadlineDate={u.deadline_date} today={today} compact />
          </div>
          </div>
        </article>)}
      </div> : <div className="glass-panel p-10 text-center">
        <h3 className="text-lg font-semibold">{hasFilter?"Nothing matches this search yet":"No announcements published yet"}</h3>
        <p className="mt-3 text-sm text-muted">{hasFilter?"Try a different search, section, or clear filters.":"Campus announcements and student opportunities will appear here after review."}</p>
        {hasFilter&&<Link href="/updates" className="mt-4 inline-flex text-accent">View all announcements</Link>}
      </div>}
      <nav aria-label="Announcement result pages" className="flex items-center justify-center gap-6 text-sm">
        {page>1&&<Link className="text-accent" href={url(filters,{page:String(page-1)})}>Previous</Link>}
        <span className="text-muted">Page {page} of {Math.max(1,Math.ceil(total/perPage))}</span>
        {page*perPage<total&&<Link className="text-accent" href={url(filters,{page:String(page+1)})}>Next</Link>}
      </nav>
    </section>
  </main>;
}
export default function UpdatesPage(props:{searchParams:Promise<Params>}) {
  return <Suspense fallback={<p role="status" className="p-10 text-center text-muted">Loading announcements…</p>}><Archive {...props}/></Suspense>;
}
