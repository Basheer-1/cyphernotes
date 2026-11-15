import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getUpdatesActor } from "@/lib/updates/auth";
import { UPDATE_CATEGORIES, UPDATE_SELECT, categoryLabels, sourceLabels, dateDisplay, type UniversityUpdate, type UpdateCategory, type SourceType } from "@/lib/updates/types";

export const metadata: Metadata = {
  title: "University Updates | SMIU Notes",
  description: "Browse the latest SMIU academic notices, exams, events, deadlines and opportunities. Searchable, dated and sourced student-maintained archive.",
};
type Params = { q?: string; category?: string; department?: string; page?: string; sort?: string; source?: string; month?: string; deadlines?: string; };
const inputClass = "mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-sm text-foreground";
function hrefFor(filters: Record<string,string>, changes: Record<string,string>) {
  const next = new URLSearchParams({ ...filters, ...changes });
  for(const [k,v] of [...next]) if(!v) next.delete(k);
  const qs = next.toString();
  return "/updates" + (qs ? "?" + qs : "");
}
async function UpdatesArchive({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const db = await createClient();
  const { data: departments, error: departmentError } = await db.from("departments")
    .select("id,name").order("name").limit(200);
  if (departmentError) throw new Error("Unable to load university departments.");
  const list = departments ?? [];
  const department = list.some(d=>d.id===params.department) ? params.department! : "";
  const category = UPDATE_CATEGORIES.includes(params.category as UpdateCategory) ? params.category! : "";
  const source = ["university_website","campus_notice","community_report"].includes(params.source ?? "") ? params.source! : "";
  const q = (params.q ?? "").trim().slice(0,120);
  const sort = params.sort === "oldest" ? "oldest" : "latest";
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month ?? "") ? params.month! : "";
  const deadlines = params.deadlines === "1" ? "1" : "";
  const p = Number(params.page ?? "1");
  const page = Number.isSafeInteger(p) && p >= 1 && p <= 10000 ? p : 1;
  const size = 12;
  let query = db.from("university_updates").select(UPDATE_SELECT,{count:"exact"}).eq("status","published");
  if (q) query = query.textSearch("search_vector", q, { type: "plain", config: "english" });
  if (category) query = query.eq("category",category);
  if (department) query = query.eq("department_id",department);
  if (source) query = query.eq("source_type",source);
  if (month) {
    const [y,m] = month.split("-").map(Number);
    const nextMonth = m === 12 ? `${y+1}-01` : `${y}-${String(m+1).padStart(2,"0")}`;
    query = query.gte("published_at",month+"-01T00:00:00Z").lt("published_at",nextMonth+"-01T00:00:00Z");
  }
  if (deadlines) query = query.gte("deadline_date", new Date().toISOString().slice(0,10));
  query = query.order("is_pinned",{ascending:false}).order("published_at",{ascending:sort==="oldest"})
    .order("id").range((page-1)*size,page*size-1);
  const { data, error, count } = await query;
  if (error) throw new Error("Unable to load university updates. Please retry.");
  const updates = (data ?? []) as UniversityUpdate[];
  const total = count ?? 0;
  const actor = await getUpdatesActor();
  const active = { q, category, department, source, sort: sort === "latest" ? "" : sort, month, deadlines };
  const hasFilters = Boolean(q || category || department || source || month || deadlines || sort === "oldest");
  return <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 sm:py-14">
    <section className="glass-panel relative overflow-hidden p-7 sm:p-12">
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-accent">The student update desk</p>
      <h1 className="mt-4 max-w-3xl font-heading text-4xl font-bold tracking-tight sm:text-5xl">What’s happening at SMIU?</h1>
      <p className="mt-5 max-w-2xl text-base leading-7 text-muted">University announcements, exam schedules, campus news, deadlines and opportunities — all in one searchable archive. Even if you joined the WhatsApp group yesterday.</p>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <a href="#updates-results" className="inline-flex min-h-11 items-center rounded-xl bg-accent-fill px-5 py-3 text-sm font-semibold text-white">Explore updates</a>
        {actor?.canEdit && <Link href="/updates/manage" className="text-sm font-semibold text-accent">Updates workspace</Link>}
      </div>
      <p className="mt-6 max-w-2xl text-xs leading-5 text-muted">Independent student-maintained archive; not an official SMIU communication channel. Verify important deadlines using the linked original source.</p>
    </section>
    <section className="glass-panel p-5 sm:p-7" aria-labelledby="filter-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="filter-heading" className="font-heading text-xl font-semibold">Find what matters</h2>
        {hasFilters && <Link href="/updates" className="text-sm font-medium text-accent">Clear all filters</Link>}
      </div>
      <nav aria-label="Categories" className="mt-4 flex flex-wrap gap-2">
        <Link href={hrefFor(active,{category:"",page:""})} className={`rounded-full border px-3 py-2 text-sm ${!category ? "border-accent bg-accent-fill text-white" : "border-line text-foreground"}`}>All</Link>
        {UPDATE_CATEGORIES.map(c=><Link key={c} href={hrefFor(active,{category:c,page:""})}
          className={`rounded-full border px-3 py-2 text-sm ${category===c ? "border-accent bg-accent-fill text-white" : "border-line text-foreground"}`}>{categoryLabels[c]}</Link>)}
      </nav>
      <form method="get" action="/updates" role="search" className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-sm font-medium">Search updates
          <input type="search" name="q" defaultValue={q} maxLength={120} placeholder="Search exams, deadline, timetable…" className={inputClass} />
        </label>
        <label className="text-sm font-medium">Category
          <select name="category" defaultValue={category} className={inputClass}><option value="">All categories</option>
            {UPDATE_CATEGORIES.map(c=><option key={c} value={c}>{categoryLabels[c]}</option>)}</select>
        </label>
        <label className="text-sm font-medium">Department
          <select name="department" defaultValue={department} className={inputClass}><option value="">University-wide / all departments</option>
            {list.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select>
        </label>
        <label className="text-sm font-medium">Source type
          <select name="source" defaultValue={source} className={inputClass}><option value="">All source types</option>
            {(["university_website","campus_notice","community_report"] as const).map(v=><option key={v} value={v}>{sourceLabels[v]}</option>)}</select>
        </label>
        <label className="text-sm font-medium">Published in
          <input type="month" name="month" defaultValue={month} className={inputClass} />
        </label>
        <label className="text-sm font-medium">Sort
          <select name="sort" defaultValue={sort} className={inputClass}><option value="latest">Newest first</option><option value="oldest">Oldest first</option></select>
        </label>
        <label className="flex items-center gap-3 text-sm font-medium">
          <input type="checkbox" name="deadlines" value="1" defaultChecked={Boolean(deadlines)} />
          Show updates with upcoming deadlines only
        </label>
        <div className="sm:col-span-2 lg:col-span-3"><button className="min-h-11 rounded-xl bg-accent-fill px-7 py-2.5 font-medium text-white">Apply filters</button></div>
      </form>
    </section>
    <section id="updates-results" className="space-y-5" aria-labelledby="result-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="result-heading" className="font-heading text-2xl font-semibold">{hasFilters ? "Search results" : "Latest university updates"}</h2>
        <p role="status" className="text-sm text-muted">{total} published update{total===1?"":"s"}</p>
      </div>
      {updates.length ? <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {updates.map(u=><article key={u.id} className="glass-panel flex h-full flex-col p-6 transition-colors hover:border-accent/40">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="rounded-full border border-line px-3 py-1 text-accent">{categoryLabels[u.category]}</span>
            {u.is_pinned && <span className="rounded-full border border-amber-500/40 px-2 py-1 text-amber-500">Important</span>}
            {u.deadline_date && <span className="rounded-full border border-line px-2 py-1 text-muted">Deadline {u.deadline_date}</span>}
          </div>
          <h3 className="mt-5 text-xl font-bold leading-snug"><Link href={`/updates/${u.slug}`} className="hover:text-accent">{u.title}</Link></h3>
          <p className="mt-3 flex-1 text-sm leading-6 text-muted">{u.summary}</p>
          <p className="mt-5 text-xs text-muted">{dateDisplay(u.published_at)} · {sourceLabels[u.source_type]}{u.department_id ? " · "+(list.find(d=>d.id===u.department_id)?.name ?? "Department") : " · All departments"}</p>
          <Link href={`/updates/${u.slug}`} className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-accent">Read full update →</Link>
        </article>)}
      </div> : <div className="glass-panel p-10 text-center">
        <h3 className="text-lg font-semibold">{hasFilters ? "No updates match those filters" : "No updates published yet"}</h3>
        <p className="mt-3 text-sm text-muted">{hasFilters ? "Try removing a filter or search for a different term." : "Verified notices will appear here after editorial review."}</p>
        {hasFilters && <Link href="/updates" className="mt-5 inline-flex text-accent">See all updates</Link>}
      </div>}
      <nav aria-label="Update pages" className="flex items-center justify-center gap-6 text-sm">
        {page>1 && <Link className="text-accent" href={hrefFor(active,{page:String(page-1)})}>Previous</Link>}
        <span className="text-muted">Page {page} of {Math.max(1,Math.ceil(total/size))}</span>
        {page*size<total && <Link className="text-accent" href={hrefFor(active,{page:String(page+1)})}>Next</Link>}
      </nav>
    </section>
    <p className="text-center text-xs text-muted">Have a university announcement? Share the original link with the editorial team. All submissions are reviewed before publication.</p>
  </div>;
}
export default function UpdatesPage(props: { searchParams: Promise<Params> }) {
  return <Suspense fallback={<p role="status" className="p-12 text-center text-muted">Loading university updates…</p>}><UpdatesArchive {...props}/></Suspense>;
}
