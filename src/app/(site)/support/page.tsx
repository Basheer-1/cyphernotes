import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getReader } from "@/lib/students/access";
import { createClient } from "@/lib/supabase/server";
import { getStudentProfile } from "@/lib/students/profile";
import { SupportForm, type SupportMethod } from "./support-form";
import { SearchSuggestions } from "@/components/ui/search-suggestions";

export const metadata = {
  title: "Support SMIU Notes — Keep Student Notes Free",
  description: "Voluntarily help keep SMIU Notes online and free for SMIU students. No paywall, no obligation.",
};
type Supporter = { name:string; department:string|null; amount:number|null; reviewed_at:string };
type TopSupporter = { name:string; department:string|null; total_amount:number; contributions:number };
type StudentSupporter = { name:string; department:string|null; last_supported:string };
type Wall = {
  verified_count:number;
  supporter_count:number;
  student_supporter_count:number;
  student_supporters:StudentSupporter[];
  recent:Supporter[];
  top:TopSupporter[];
};
async function supportFormTimestamp(){
  await connection();
  return Date.now();
}
type DirectoryParams={q?:string;department?:string;page?:string};
async function Content({searchParams}:{searchParams:Promise<DirectoryParams>}) {
  await connection();
  const params=await searchParams;
  const query=typeof params.q==="string"?params.q.slice(0,100):"";
  const department=typeof params.department==="string"?params.department.slice(0,120):"";
  const rawPage=Number(params.page??1);
  const directoryPage=Number.isInteger(rawPage)&&rawPage>=1&&rawPage<=10000?rawPage:1;
  const reader = await getReader();
  const db = reader?.db ?? await createClient();
  const [m,w,directory] = await Promise.all([
    db.rpc("support_enabled_methods"),
    db.rpc("support_public_wall"),
    db.rpc("support_student_directory",{p_query:query,p_department:department,p_page:directoryPage,p_size:20}),
  ]);
  if (m.error || w.error || directory.error) throw new Error("Support details are temporarily unavailable.");
  const directoryData=(directory.data??{items:[],total:0,page:1,size:20,departments:[]}) as {
    items:Array<{name:string;department:string|null}>;total:number;page:number;size:number;departments:string[];
  };
  const directoryHref=(page:number)=>"/support?"+new URLSearchParams({q:query,department,page:String(page)}).toString()+"#supporters";
  const startedAt = await supportFormTimestamp();
  const methods = (m.data ?? []) as SupportMethod[];
  const wall = (w.data ?? {
    verified_count:0,supporter_count:0,student_supporter_count:0,
    student_supporters:[],recent:[],top:[],
  }) as Wall;
  // Never silently treat a signed-in but unverified account as a guest.
  const { data: { user } } = await db.auth.getUser();
  const verification = user ? await db.rpc("student_verification_status") : null;
  const student = Boolean(user && !verification?.error && verification?.data?.status === "verified");
  const profile = student ? await getStudentProfile(db) : null;
  const { data: savedPhone } = student ? await db.rpc("support_my_contact_phone") : { data: null };
  return <main className="view-page view-support mx-auto w-full max-w-6xl space-y-10 px-4 py-12 sm:px-6">
    <header className="glass-panel relative overflow-hidden p-7 sm:p-12">
      <p className="text-sm font-semibold uppercase tracking-[.18em] text-accent">Made by students · Kept free for students</p>
      <h1 className="mt-4 max-w-3xl font-heading text-4xl font-bold tracking-tight sm:text-5xl">
        Help keep SMIU Notes free for everyone.
      </h1>
      <p className="mt-5 max-w-3xl text-lg leading-relaxed text-muted">
        A free note can make a tough study day easier. SMIU Notes is built and maintained by students,
        but keeping the website and its storage available takes time and resources.
        If this project has helped you, an optional contribution can help us maintain and improve it.
      </p>
      <p className="mt-4 max-w-3xl text-sm text-muted">
        No minimum donation, no locked notes, no special academic privileges. Whether you support or not,
        SMIU Notes stays free to use. Please contribute only if you can comfortably afford it.
      </p>
      <div className="mt-7 flex flex-wrap gap-3">
        <a href="#support-form" className="inline-flex min-h-12 items-center rounded-xl bg-accent-fill px-6 py-3 font-semibold text-white">
          Support SMIU Notes
        </a>
        <a href="#supporters" className="inline-flex min-h-12 items-center rounded-xl border border-line px-6 py-3 font-medium text-accent">
          Meet our supporters
        </a>
      </div>
      <p className="mt-5 text-xs text-muted">
        Independent student project — not affiliated with, endorsed or administered by SMIU. This is voluntary website support, not a university payment.
      </p>
    </header>

    <section aria-labelledby="why-support" className="view-benefits grid gap-4 sm:grid-cols-3">
      {[
        ["Keep it available","Help cover hosting, database and file-storage costs so students can access notes whenever they need them."],
        ["Make it better","Support more accessible pages, improved search and maintenance of the note-viewing experience."],
        ["Leave learning free","Help us keep study notes available without charging students for essential learning material."],
      ].map(([title,description]) => <article key={title} className="glass-panel p-6">
        <h2 id={title==="Keep it available"?"why-support":undefined} className="text-lg font-bold">{title}</h2>
        <p className="mt-3 text-sm leading-relaxed text-muted">{description}</p>
      </article>)}
    </section>

    <div className="view-support-columns grid gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <section id="support-form" aria-labelledby="support-heading" className="scroll-mt-28 space-y-5">
        <h2 id="support-heading" className="font-heading text-2xl font-bold">Contribute any amount you&apos;re comfortable with</h2>
        <p className="text-sm text-muted">
          Bank transfers are made through your bank, not through this website.
          Upload your payment screenshot or receipt after transferring; the admin independently checks the bank credit.
          The recipient is a separate, authorized account holder, not SMIU.
        </p>
        <SupportForm methods={methods} student={student} name={profile?.student_name??null}
          department={profile?.department??null} savedPhone={savedPhone??null}
          signedIn={Boolean(user)} startedAt={startedAt}/>
      </section>
      <aside id="supporters" className="scroll-mt-28 space-y-5">
        <section className="glass-panel p-6" aria-label="Verified student supporters">
          <h3 className="text-lg font-semibold">Students who support SMIU Notes</h3>
          <p className="mt-2 text-sm text-muted">
            Only verified students who opted into public recognition appear here.
            Names come from approved student records; private student IDs, contacts and receipts are never displayed.
          </p>
          <form action="/support" method="get" role="search"
            className="mt-5 grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Search by name
              <SearchSuggestions kind="supporters" initialValue={query}
                className="mt-2 min-h-11 w-full rounded-xl border border-line bg-surface-solid px-3"
                placeholder="Find a student supporter"/>
            </label>
            <label className="text-sm">
              Department
              <select name="department" defaultValue={department}
                className="mt-2 min-h-11 w-full rounded-xl border border-line bg-surface-solid px-3">
                <option value="">All departments</option>
                {directoryData.departments.map(d=><option key={d} value={d}>{d}</option>)}
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <button type="submit" className="min-h-11 rounded-xl bg-accent-fill px-5 py-2 font-semibold text-white">Apply</button>
              <Link href="/support#supporters" className="text-sm text-accent">Clear filters</Link>
            </div>
          </form>
          <p role="status" className="mt-5 text-sm text-muted">
            {directoryData.total} matching public supporter{directoryData.total===1?"":"s"} · Page {directoryPage}
          </p>
          {directoryData.items.length===0 ?
            <p className="mt-4 text-sm text-muted">No consenting student supporters match these filters.</p>:
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {directoryData.items.map((supporter,i)=>
                <li key={i} className="rounded-xl border border-line p-3">
                  <p className="break-words font-semibold">{supporter.name}</p>
                  {supporter.department && <p className="mt-1 text-xs text-muted">{supporter.department}</p>}
                </li>
              )}
            </ul>}
          <nav className="mt-6 flex items-center justify-between gap-3 text-sm" aria-label="Student supporter pages">
            {directoryPage>1?<Link className="text-accent" href={directoryHref(directoryPage-1)}>Previous</Link>:<span/>}
            {directoryPage*directoryData.size<directoryData.total?
              <Link className="text-accent" href={directoryHref(directoryPage+1)}>Next →</Link>:<span/>}
          </nav>
        </section>
        <section className="glass-panel p-6" aria-label="Recent supporters">
          <h3 className="text-lg font-semibold">Recent supporters</h3>
          {wall.recent.length===0 ? <p className="mt-3 text-sm text-muted">Supporters who choose to be recognized will appear here after bank confirmation.</p> :
          <ol className="mt-4 space-y-4">{wall.recent.map((s,i)=><li key={i} className="border-b border-line pb-3 last:border-0">
            <p className="break-words font-semibold">{s.name}</p>
            {s.department && <p className="text-xs text-muted">{s.department}</p>}
            {s.amount !== null && <p className="text-xs text-accent">PKR {Number(s.amount).toLocaleString("en-PK")}</p>}
          </li>)}</ol>}
        </section>
        <section className="glass-panel p-6" aria-label="Opt-in top supporters">
          <h3 className="text-lg font-semibold">Top Supporters</h3>
          <p className="mt-2 text-xs text-muted">Only supporters who opted into public amounts and recognition are ranked. Giving more never unlocks features.</p>
          {wall.top.length===0 ? <p className="mt-4 text-sm text-muted">Optional leaderboard entries will appear after confirmed transfers.</p>:
          <ol className="mt-4 space-y-4">{wall.top.map((s,i)=><li key={i} className="flex items-start gap-3 border-b border-line pb-3 last:border-0">
            <span aria-hidden="true" className="text-lg font-bold text-accent">{i+1}.</span>
            <div className="min-w-0"><p className="break-words font-semibold">{s.name}</p>
              {s.department && <p className="text-xs text-muted">{s.department}</p>}
              <p className="text-xs text-accent">PKR {Number(s.total_amount).toLocaleString("en-PK")}</p></div>
          </li>)}</ol>}
        </section>
        <section className="glass-panel p-6">
          <h3 className="font-semibold">Before contributing</h3>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Contributions are voluntary transfers for website upkeep, not tax-deductible charity payments.
            SMIU Notes does not promise refunds, receipts from a payment processor, academic results or privileged access.
            Check account details in your banking app. The team reviews submitted transfer claims manually.
          </p>
          <Link href="/contact" className="mt-4 inline-flex min-h-11 items-center font-medium text-accent">
            Ask a question about supporting
          </Link>
        </section>
      </aside>
    </div>
  </main>;
}
export default function SupportPage({searchParams}:{searchParams:Promise<DirectoryParams>}) {
  return <Suspense fallback={<p role="status" className="p-10 text-center text-muted">Loading secure support options…</p>}><Content searchParams={searchParams}/></Suspense>;
}
