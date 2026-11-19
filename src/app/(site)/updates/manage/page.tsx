import { connection } from "next/server";
import { Suspense } from "react";
import { UpdateCoverUpload } from "./update-cover-upload";
import { deleteArchivedUpdate } from "../archive-actions";
import { ArchiveBulkDelete } from "./archive-bulk-delete";
import Link from "next/link";
import { requireUpdatesActor } from "@/lib/updates/auth";
import { UPDATE_CATEGORIES, UPDATE_SELECT, categoryLabels, streamLabels, isUpdateExpired, getUpdateDeadlineState, deadlineBadgeClasses, deadlineBadgeLabels, type UniversityUpdate } from "@/lib/updates/types";
import { ActionForm } from "@/components/staff/action-form";
import { saveUniversityUpdate, moderateUniversityUpdate } from "../actions";
import { createClient } from "@/lib/supabase/server";
export const metadata = { title: "Updates newsroom", robots: { index: false, follow: false } };
const input = "mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-sm text-foreground";
function UpdateForm({ update }: {update?:UniversityUpdate}) {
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
      <label className="block text-sm font-medium sm:col-span-2">Main section
        <select name="stream" required defaultValue={update?.stream ?? "campus"} className={input}>
          <option value="campus">Campus Updates — SMIU notices, timetables, exams, tech fests</option>
          <option value="opportunities">Student Opportunities — internships, scholarships, government schemes</option>
        </select>
      </label>
      <label className="block text-sm font-medium">Category
        <select name="category" required defaultValue={update?.category ?? "academics"} className={input}>
          {UPDATE_CATEGORIES.map(c=><option key={c} value={c}>{categoryLabels[c]}</option>)}
        </select>
      </label>
      {/* Preserve existing editorial provenance without a confusing input. */}
      <input type="hidden" name="source_type" value={update?.source_type ?? "community_report"}/>
      <label className="block text-sm font-medium">Source name
        <input name="source_label" required minLength={3} maxLength={160} defaultValue={update?.source_label} className={input} placeholder="SMIU website, Registrar Office, student group…"/>
      </label>
      <label className="block text-sm font-medium sm:col-span-2">Original source link (optional)
        <input name="source_url" type="url" maxLength={1500} defaultValue={update?.source_url ?? ""} className={input} placeholder="https://instagram.com/p/... or official announcement URL"/>
        <span className="mt-1 block text-xs font-normal text-muted">Link to the original announcement (Instagram post, university notice, or other source). HTTPS only.</span>
      </label>
      <label className="block text-sm font-medium sm:col-span-2">Direct application link (optional)
        <input name="application_url" type="url" maxLength={1500} defaultValue={update?.application_url ?? ""} className={input} placeholder="https://forms.gle/... or official application page"/>
        <span className="mt-1 block text-xs font-normal text-muted">Students see an Apply Now button only when you provide this link. HTTPS only.</span>
      </label>
      <label className="block text-sm font-medium">Event / announcement date
        <input name="event_date" type="date" defaultValue={update?.event_date ?? ""} className={input}/>
      </label>
      <label className="block text-sm font-medium">Deadline date (optional)
        <input name="deadline_date" type="date" defaultValue={update?.deadline_date ?? ""} className={input}/>
      </label>
    </div>
    <p className="text-xs leading-5 text-muted">All published updates are visible to everyone. Mention relevant departments in the headline/body if useful. Copy the facts, not someone else&apos;s article. Do not publish personal information or screenshots of private student chats. Original source and direct application links are separate and optional; leave either blank to hide its link. An administrator reviews publication.</p>
  </ActionForm>;
}
async function Newsroom({searchParams}: {searchParams:Promise<{status?:string,page?:string}>}) {
  await connection(); // Deadline badges use the request-time calendar.
  const actor=await requireUpdatesActor();
  const params=await searchParams;
  const status=["all","draft","published","archived"].includes(params.status??"") ? params.status! : "all";
  const n=Number(params.page??"1");
  const page=Number.isSafeInteger(n)&&n>=1&&n<=10000?n:1;
  const db=await createClient();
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
      {actor.fullAdmin && <Link href="/admin/updates" className="mt-4 inline-flex min-h-11 items-center font-semibold text-accent">Manage Updates Editors →</Link>}
    </section>
    <section className="glass-panel p-6 sm:p-8">
      <h2 className="font-heading text-xl font-semibold">Create an update</h2>
      <p className="my-4 text-sm text-muted">Choose Campus Updates or Student Opportunities. Save the draft first, then expand it under My submissions below to upload an optional cover image to R2. Drafts remain private until admin review.</p>
      <UpdateForm/>
    </section>
    <section className="glass-panel p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-heading text-xl font-semibold">{actor.admin?"All submissions":"My submissions"}</h2><p className="text-sm text-muted">{count??0} results</p></div>
      <nav className="my-5 flex flex-wrap gap-2" aria-label="Filter submission status">
        {(["all","draft","published","archived"] as const).map(value=><Link key={value} href={`/updates/manage?status=${value}`} className={`rounded-full border px-4 py-2 text-sm capitalize ${status===value?"border-accent bg-accent-fill text-white":"border-line"}`}>{value}</Link>)}
      </nav>
      {actor.fullAdmin && status==="archived" && <ArchiveBulkDelete initialCount={count??0}/>}
      <div className="space-y-4">
        {updates.map(u=><details key={u.id} className="rounded-xl border border-line bg-surface-solid p-4">
          <summary className="cursor-pointer break-words font-semibold">{u.title}
            <span className="ml-2 inline-flex flex-wrap items-center gap-2 align-middle text-xs font-normal">
              <span className="rounded-full border border-line px-2 py-1 uppercase text-muted">{u.status}</span>
              {u.status==="published" && <span className={`rounded-full border px-2 py-1 font-semibold ${deadlineBadgeClasses[getUpdateDeadlineState(u.deadline_date,u.event_date)]}`}>{deadlineBadgeLabels[getUpdateDeadlineState(u.deadline_date,u.event_date)]}</span>}
              <span className="text-muted">{streamLabels[u.stream]} · {categoryLabels[u.category]}</span>
              {u.is_pinned && <span className="rounded-full border border-amber-500/40 px-2 py-1 font-semibold text-amber-500">Important</span>}
            </span>
          </summary>
          <div className="mt-5 space-y-4">
            {u.cover_path && <a href={`/api/updates/image/${u.id}`} target="_blank" rel="noopener noreferrer" className="inline-block text-sm text-accent underline">View current cover image</a>}
            {u.status==="published" && <Link href={`/updates/${u.slug}`} className="text-sm text-accent">Open public article →</Link>}
            {(actor.admin || u.status==="draft") &&
              <div className="rounded-xl border border-line p-4">
                <h3 className="mb-4 font-semibold">Edit article</h3>
                <UpdateForm update={u}/>
                <div className="mt-5"><UpdateCoverUpload id={u.id} hasCover={Boolean(u.cover_path)} status={u.status}/></div>
              </div>}
            {actor.fullAdmin && u.status==="archived" && <ActionForm action={deleteArchivedUpdate} label="Permanently delete archived post" confirm="PERMANENTLY delete this archived update and its R2 image? This cannot be undone."><input type="hidden" name="id" value={u.id}/></ActionForm>}
            {actor.admin && <div className="rounded-xl border border-line p-4">
              <h3 className="mb-3 font-semibold">Publication controls</h3>
              <p className="mb-4 text-sm text-muted">Change the publication status or mark an existing published update Important without republishing it. Pin only genuinely urgent notices.</p>
              <ActionForm action={moderateUniversityUpdate} label="Save publication decision"
                confirm="Apply this publication decision to the public updates archive?">
                <input type="hidden" name="id" value={u.id}/>
                <label className="block text-sm">Decision
                  <select name="operation" defaultValue="keep" className={input}>
                    <option value="keep">Keep current status ({u.status})</option>
                    <option value="publish">Publish / republish</option>
                    <option value="archive">Archive / remove from public listing</option>
                    <option value="draft">Return to draft</option>
                  </select>
                </label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="pinned" defaultChecked={u.is_pinned}/> Mark as Important (editable after publishing)</label>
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
