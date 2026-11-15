import { Suspense } from "react";
import Link from "next/link";
import { requireUpdatesActor } from "@/lib/updates/auth";
import { UPDATE_CATEGORIES, UPDATE_SELECT, categoryLabels, sourceLabels, type UniversityUpdate, type UpdateCategory, type SourceType } from "@/lib/updates/types";
import { ActionForm } from "@/components/staff/action-form";
import { saveUniversityUpdate, moderateUniversityUpdate } from "../actions";
import { createClient } from "@/lib/supabase/server";
export const metadata = { title: "Updates newsroom", robots: { index: false, follow: false } };
const input = "mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-sm text-foreground";
function UpdateForm({ update, departments }: {update?:UniversityUpdate;departments:Array<{id:string;name:string}>}) {
  return <ActionForm action={saveUniversityUpdate} label={update ? "Save changes" : "Save draft"}>
    {update && <input name="id" type="hidden" value={update.id}/>}
    <label className="block text-sm font-medium">Headline
      <input name="title" required minLength={8} maxLength={180} defaultValue={update?.title} className={input} placeholder="e.g. Revised final examination schedule"/>
    </label>
    <label className="block text-sm font-medium">Short summary (15–500 characters)
      <textarea name="summary" required minLength={15} maxLength={500} rows={3} defaultValue={update?.summary} className={input} placeholder="What happened, who is affected, and what should students do?"/>
    </label>
    <label className="block text-sm font-medium">Full update (plain text)
      <textarea name="body" required minLength={30} maxLength={12000} rows={9} defaultValue={update?.body} className={input} placeholder="Add key facts, instructions, dates, official department, context, and any correction history."/>
    </label>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block text-sm font-medium">Category
        <select name="category" required defaultValue={update?.category ?? "academics"} className={input}>
          {UPDATE_CATEGORIES.map(c=><option key={c} value={c}>{categoryLabels[c]}</option>)}
        </select>
      </label>
      <label className="block text-sm font-medium">Target department
        <select name="department_id" defaultValue={update?.department_id ?? ""} className={input}>
          <option value="">All departments</option>
          {departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </label>
      <label className="block text-sm font-medium">Source type
        <select name="source_type" required defaultValue={update?.source_type ?? "community_report"} className={input}>
          {(["university_website","campus_notice","community_report"] as const).map(t=><option key={t} value={t}>{sourceLabels[t]}</option>)}
        </select>
      </label>
      <label className="block text-sm font-medium">Source name
        <input name="source_label" required minLength={3} maxLength={160} defaultValue={update?.source_label} className={input} placeholder="SMIU website, Registrar Office, student group…"/>
      </label>
      <label className="block text-sm font-medium sm:col-span-2">Original source URL (https:// only, optional unless University website)
        <input name="source_url" type="url" maxLength={1500} defaultValue={update?.source_url ?? ""} className={input} placeholder="https://www.smiu.edu.pk/..."/>
      </label>
      <label className="block text-sm font-medium">Event / announcement date
        <input name="event_date" type="date" defaultValue={update?.event_date ?? ""} className={input}/>
      </label>
      <label className="block text-sm font-medium">Deadline date (optional)
        <input name="deadline_date" type="date" defaultValue={update?.deadline_date ?? ""} className={input}/>
      </label>
    </div>
    <p className="text-xs leading-5 text-muted">Copy the facts, not someone else's article. Do not publish personal information or screenshots of private student chats. University website sources must link to a smiu.edu.pk page. An administrator reviews publication.</p>
  </ActionForm>;
}
async function Newsroom({searchParams}: {searchParams:Promise<{status?:string,page?:string}>}) {
  const actor=await requireUpdatesActor();
  const params=await searchParams;
  const status=["all","draft","published","archived"].includes(params.status??"") ? params.status! : "all";
  const n=Number(params.page??"1");
  const page=Number.isSafeInteger(n)&&n>=1&&n<=10000?n:1;
  const db=await createClient();
  const {data:departments,error:deptError}=await db.from("departments").select("id,name").order("name").limit(200);
  if(deptError)throw new Error("Cannot load departments.");
  let query=db.from("university_updates").select(UPDATE_SELECT,{count:"exact"});
  if(!actor.admin)query=query.eq("author_id",actor.user.id);
  if(status!=="all")query=query.eq("status",status);
  const {data,error,count}=await query.order("updated_at",{ascending:false})
    .range((page-1)*12,page*12-1);
  if(error)throw new Error("Unable to load the newsroom. Check access and retry.");
  const updates=(data??[]) as UniversityUpdate[];
  return <main className="mx-auto max-w-6xl space-y-7 px-4 py-10 sm:px-6 sm:py-16">
    <section className="glass-panel p-6 sm:p-10">
      <Link href="/updates" className="text-sm font-semibold text-accent">← Public updates</Link>
      <p className="mt-5 text-xs font-semibold uppercase tracking-widest text-accent">{actor.admin?"Admin editorial desk":"Updates Editor"}</p>
      <h1 className="mt-2 font-heading text-3xl font-bold">University Updates newsroom</h1>
      <p className="mt-3 text-muted">Prepare accurate, useful announcements. Published news is public; unpublished drafts stay private to their editor and administrators.</p>
      {actor.admin && <Link href="/admin/updates" className="mt-4 inline-flex min-h-11 items-center font-semibold text-accent">Manage Updates Editors →</Link>}
    </section>
    <section className="glass-panel p-6 sm:p-8">
      <h2 className="font-heading text-xl font-semibold">Create an update</h2>
      <p className="my-4 text-sm text-muted">The initial save always creates a private draft. University notices must be checked against their original source before an admin publishes them.</p>
      <UpdateForm departments={departments??[]}/>
    </section>
    <section className="glass-panel p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-heading text-xl font-semibold">{actor.admin?"All submissions":"My submissions"}</h2><p className="text-sm text-muted">{count??0} results</p></div>
      <nav className="my-5 flex flex-wrap gap-2" aria-label="Filter submission status">
        {(["all","draft","published","archived"] as const).map(value=><Link key={value} href={`/updates/manage?status=${value}`} className={`rounded-full border px-4 py-2 text-sm capitalize ${status===value?"border-accent bg-accent-fill text-white":"border-line"}`}>{value}</Link>)}
      </nav>
      <div className="space-y-4">
        {updates.map(u=><details key={u.id} className="rounded-xl border border-line bg-surface-solid p-4">
          <summary className="cursor-pointer break-words font-semibold">{u.title} <span className="ml-2 text-xs font-normal uppercase text-muted">{u.status} · {categoryLabels[u.category]}</span></summary>
          <div className="mt-5 space-y-4">
            {u.status==="published" && <Link href={`/updates/${u.slug}`} className="text-sm text-accent">Open public article →</Link>}
            {(actor.admin || u.status==="draft") &&
              <div className="rounded-xl border border-line p-4">
                <h3 className="mb-4 font-semibold">Edit article</h3>
                <UpdateForm update={u} departments={departments??[]}/>
              </div>}
            {actor.admin && <div className="rounded-xl border border-line p-4">
              <h3 className="mb-3 font-semibold">Publication controls</h3>
              <p className="mb-4 text-sm text-muted">Verify accuracy, source and deadlines first. Pin only genuinely urgent notices.</p>
              <ActionForm action={moderateUniversityUpdate} label="Save publication decision"
                confirm="Apply this publication decision to the public updates archive?">
                <input type="hidden" name="id" value={u.id}/>
                <label className="block text-sm">Decision
                  <select name="operation" defaultValue={u.status==="published"?"archive":"publish"} className={input}>
                    <option value="publish">Publish / republish</option>
                    <option value="archive">Archive / remove from public listing</option>
                    <option value="draft">Return to draft</option>
                  </select>
                </label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="pinned" defaultChecked={u.is_pinned}/> Pin as important (on publish)</label>
              </ActionForm>
            </div>}
          </div>
        </details>)}
        {!updates.length && <p className="text-sm text-muted">No submissions match this filter.</p>}
      </div>
      <nav aria-label="Newsroom pages" className="mt-6 flex items-center gap-5 text-sm">
        {page>1&&<Link className="text-accent" href={`/updates/manage?status=${status}&page=${page-1}`}>Previous</Link>}
        <span className="text-muted">Page {page} of {Math.max(1,Math.ceil((count??0)/12))}</span>
        {page*12<(count??0)&&<Link className="text-accent" href={`/updates/manage?status=${status}&page=${page+1}`}>Next</Link>}
      </nav>
    </section>
  </main>;
}
export default function UpdatesWorkspace(props:{searchParams:Promise<{status?:string,page?:string}>}) {
  return <Suspense fallback={<p role="status" className="p-10 text-center text-muted">Loading editorial workspace…</p>}><Newsroom {...props}/></Suspense>;
}
