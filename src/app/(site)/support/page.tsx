import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getReader } from "@/lib/students/access";
import { createClient } from "@/lib/supabase/server";
import { getStudentProfile } from "@/lib/students/profile";
import { SupportForm, type SupportMethod } from "./support-form";

export const metadata = {
  title: "Support CypherNotes — Keep Student Notes Free",
  description: "Voluntarily help keep CypherNotes online and free for SMIU students. No paywall, no obligation.",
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
async function Content() {
  await connection();
  const reader = await getReader();
  const db = reader?.db ?? await createClient();
  const [m,w] = await Promise.all([
    db.rpc("support_enabled_methods"),
    db.rpc("support_public_wall"),
  ]);
  if (m.error || w.error) throw new Error("Support details are temporarily unavailable.");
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
  return <main className="mx-auto w-full max-w-6xl space-y-10 px-4 py-12 sm:px-6">
    <header className="glass-panel relative overflow-hidden p-7 sm:p-12">
      <p className="text-sm font-semibold uppercase tracking-[.18em] text-accent">Made by students · Kept free for students</p>
      <h1 className="mt-4 max-w-3xl font-heading text-4xl font-bold tracking-tight sm:text-5xl">
        Help keep CypherNotes free for everyone.
      </h1>
      <p className="mt-5 max-w-3xl text-lg leading-relaxed text-muted">
        A free note can make a tough study day easier. CypherNotes is built and maintained by students,
        but keeping the website and its storage available takes time and resources.
        If this project has helped you, an optional contribution can help us maintain and improve it.
      </p>
      <p className="mt-4 max-w-3xl text-sm text-muted">
        No minimum donation, no locked notes, no special academic privileges. Whether you support or not,
        CypherNotes stays free to use. Please contribute only if you can comfortably afford it.
      </p>
      <div className="mt-7 flex flex-wrap gap-3">
        <a href="#support-form" className="inline-flex min-h-12 items-center rounded-xl bg-accent-fill px-6 py-3 font-semibold text-white">
          Support CypherNotes
        </a>
        <a href="#supporters" className="inline-flex min-h-12 items-center rounded-xl border border-line px-6 py-3 font-medium text-accent">
          Meet our supporters
        </a>
      </div>
      <p className="mt-5 text-xs text-muted">
        Independent student project — not affiliated with, endorsed or administered by SMIU. This is voluntary website support, not a university payment.
      </p>
    </header>

    <section aria-labelledby="why-support" className="grid gap-4 sm:grid-cols-3">
      {[
        ["Keep it available","Help cover hosting, database and file-storage costs so students can access notes whenever they need them."],
        ["Make it better","Support more accessible pages, improved search and maintenance of the note-viewing experience."],
        ["Leave learning free","Help us keep study notes available without charging students for essential learning material."],
      ].map(([title,description]) => <article key={title} className="glass-panel p-6">
        <h2 id={title==="Keep it available"?"why-support":undefined} className="text-lg font-bold">{title}</h2>
        <p className="mt-3 text-sm leading-relaxed text-muted">{description}</p>
      </article>)}
    </section>

    <div className="grid gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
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
        <div className="glass-panel p-6">
          <p className="text-sm font-semibold text-accent">A small thank-you</p>
          <h2 className="mt-2 text-2xl font-bold">Our Student Supporters</h2>
          <p className="mt-3 text-sm text-muted">
            Every confirmed contribution matters. Names appear only with supporter permission,
            and payment amounts are optional. No one needs to donate to belong here.
          </p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-line p-3">
              <p className="text-2xl font-bold text-accent">{wall.supporter_count ?? 0}</p>
              <p className="mt-1 text-xs text-muted">Unique supporters</p>
            </div>
            <div className="rounded-xl border border-line p-3">
              <p className="text-2xl font-bold text-accent">{wall.verified_count}</p>
              <p className="mt-1 text-xs text-muted">Confirmed contributions</p>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted">A supporter is counted once even after multiple verified contributions. The total includes student and guest supporters; names appear only with permission.</p>
        </div>
        <section className="glass-panel p-6" aria-label="Verified student supporters">
          <h3 className="text-lg font-semibold">Students who support CypherNotes</h3>
          <p className="mt-2 text-sm text-muted">
            {wall.student_supporter_count ?? 0} unique verified student supporter{wall.student_supporter_count===1?"":"s"}.
            Only students who choose public recognition are named below.
            Student IDs, contacts, and private payment information are never displayed.
          </p>
          {!wall.student_supporters?.length ?
            <p className="mt-4 text-sm text-muted">Verified students who opt into public recognition will appear here after their contribution is confirmed.</p> :
            <ul className="mt-4 space-y-3">
              {wall.student_supporters.map((supporter,i)=>
                <li key={i} className="rounded-xl border border-line p-3">
                  <p className="break-words font-semibold">{supporter.name}</p>
                  {supporter.department && <p className="mt-1 text-xs text-muted">{supporter.department}</p>}
                </li>
              )}
            </ul>}
          {(wall.student_supporter_count??0)>100 &&
            <p className="mt-3 text-xs text-muted">Showing up to 100 recently active, publicly opted-in students.</p>}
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
            CypherNotes does not promise refunds, receipts from a payment processor, academic results or privileged access.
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
export default function SupportPage() {
  return <Suspense fallback={<p role="status" className="p-10 text-center text-muted">Loading secure support options…</p>}><Content/></Suspense>;
}
