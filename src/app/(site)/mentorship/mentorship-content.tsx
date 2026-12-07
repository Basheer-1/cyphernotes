import Link from "next/link";
import { redirect } from "next/navigation";
import { getReader, requireReader } from "@/lib/students/access";
import { requireContentAdmin } from "@/lib/auth/staff";
import { mentorshipDashboard, updateMentorship, type View } from "@/lib/mentorship";

const dateFormat = new Intl.DateTimeFormat("en-PK", {
  timeZone: "Asia/Karachi", dateStyle: "medium", timeStyle: "short",
});
const field = "rounded-xl glass-nested-corner border border-line bg-surface-solid p-2";
const button = "rounded-xl glass-nested-corner border border-line px-4 py-2 font-semibold text-accent";

function pathFor(view: View) {
  if (view === "admin") return "/admin/mentorship";
  return view === "student" ? "/mentorship" : "/mentorship?view=mentor";
}

async function change(view: View, action: string, id: string | null, form: FormData) {
  "use server";
  if (view === "admin") await requireContentAdmin();
  const { db } = await requireReader();
  let ok = false;
  try {
    // Each RPC validates the actor again because forms can be submitted directly.
    if (action === "add_topic") {
      const { data, error } = await db.rpc("mentorship_add_topic", {
        p_name: String(form.get("topic") ?? "").trim(),
      });
      ok = !error && data === true;
    } else if (action === "grant" || action === "revoke") {
      const { error } = await db.rpc("mentorship_set_mentor", {
        p_student_id: String(form.get("student_id") ?? "").slice(0, 80),
        p_enable: action === "grant",
      });
      ok = !error;
    } else if (action === "add_slot") {
      const start = String(form.get("start") ?? "");
      if (/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(start)) {
        ({ ok } = await updateMentorship(db, {
          p_action: action, p_topic: form.get("topic"), p_start: start + ":00+05:00",
          p_venue: form.get("venue"), p_mentor: form.get("mentor"),
        }));
      }
    } else if (id) {
      ({ ok } = await updateMentorship(db, { p_action: action, p_id: id }));
    }
  } catch {
    ok = false;
  }
  const base = pathFor(view);
  redirect(base + (view === "mentor" ? "&" : "?") + "result=" + (ok ? "saved" : "failed"));
}

export type MentorshipSearch = Promise<Record<string, string | string[] | undefined>>;

export async function MentorshipContent({ searchParams, admin = false }: { searchParams: MentorshipSearch; admin?: boolean }) {
  const query = await searchParams;
  if (admin) await requireContentAdmin();
  const view: View = admin ? "admin" : query.view === "mentor" ? "mentor" : "student";
  const reader = await getReader();
  if (!reader) return <p>Sign in to use mentorship. <Link className="text-accent" href="/verify">Student sign-in →</Link></p>;
  const { data: access, error } = await reader.db.rpc("mentorship_access");
  if (error) throw new Error("Could not check mentorship access.");
  const dashboard = await mentorshipDashboard(reader.db, view);
  const topics = dashboard?.topics ?? [];
  const requestedTopic = typeof query.topic === "string" && topics.includes(query.topic) ? query.topic : "";
  const requestedTime = typeof query.start === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(query.start)
    ? Date.parse(query.start + ":00+05:00") : NaN;
  const futureMatches = dashboard?.slots.filter((slot) =>
    (!requestedTopic || slot.topic === requestedTopic) &&
    (!Number.isFinite(requestedTime) || Date.parse(slot.starts_at) >= requestedTime)) ?? [];
  const exactMatches = futureMatches.filter((slot) => Date.parse(slot.starts_at) === requestedTime);
  const slots = view !== "student" ? dashboard?.slots ?? [] : exactMatches.length
    ? exactMatches : Number.isFinite(requestedTime) ? futureMatches.slice(0, 3) : futureMatches;
  return <>
    {view !== "admin" && <nav className="flex flex-wrap gap-3" aria-label="Mentorship">
      {access?.student && <Link className={button} href="/mentorship">Student bookings</Link>}
      {access?.mentor && <Link className={button} href={pathFor("mentor")}>Mentor dashboard</Link>}
    </nav>}
    {!dashboard ? <p>{view === "student"
      ? <>You need a verified Student Card to book a session. <Link href="/profile/verification" className="text-accent">Check verification →</Link></>
      : "Your account does not have access to this dashboard."}</p> : <>
      {query.result === "saved" && <p role="status">Mentorship updated.</p>}
      {query.result === "failed" && <p role="alert">Could not save this change. Check the details or try another slot.</p>}
      {view === "admin" && <section className="glass-panel glass-form-inset space-y-3">
        <h2 className="text-xl font-semibold">Mentorship topics</h2>
        <form action={change.bind(null, view, "add_topic", null)} className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1">Topic name<input name="topic" required maxLength={80} className={field} /></label>
          <button className={button}>Add topic</button>
        </form>
        {topics.length ? <ul className="list-inside list-disc">{topics.map(topic => <li key={topic}>{topic}</li>)}</ul> : <p>No topics have been added.</p>}
      </section>}
      {view === "admin" && <section className="glass-panel glass-form-inset space-y-3">
        <h2 className="text-xl font-semibold">Mentor roles</h2>
        <form action={change.bind(null, view, "grant", null)} className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1">Student ID<input name="student_id" required maxLength={80} className={field} /></label>
          <button className={button}>Assign Mentor role</button>
        </form>
        {dashboard.mentors.map(mentor => <form key={mentor.id} className="flex flex-wrap items-center gap-3" action={change.bind(null, view, "revoke", null)}>
          <input type="hidden" name="student_id" value={mentor.id} />
          <span>{mentor.name} · {mentor.id}</span><button className={button}>Remove Mentor role</button>
        </form>)}
      </section>}
      {view === "mentor" && !topics.length && <p>DSA needs to add a topic before you can publish availability.</p>}
      {view !== "student" && topics.length > 0 && (view === "mentor" || dashboard.mentors.length > 0) &&
        <section className="glass-panel glass-form-inset space-y-3">
          <h2 className="text-xl font-semibold">Add availability</h2>
          <form action={change.bind(null, view, "add_slot", null)} className="flex flex-wrap items-end gap-3">
            {view === "admin" && <label className="grid gap-1">Mentor<select name="mentor" className={field}>
              {dashboard.mentors.map(mentor => <option key={mentor.id} value={mentor.id}>{mentor.name} ({mentor.id})</option>)}
            </select></label>}
            <label className="grid gap-1">Topic<select name="topic" className={field}>
              {topics.map(topic => <option key={topic}>{topic}</option>)}
            </select></label>
            <label className="grid gap-1">Start time (PKT)<input name="start" type="datetime-local" required step={1800} className={field} /></label>
            <label className="grid gap-1">Venue<input name="venue" required maxLength={120} className={field} /></label>
            <button className={button}>Add slot</button>
          </form>
        </section>}
      <section className="glass-panel glass-form-inset space-y-3">
        <h2 className="text-xl font-semibold">Available sessions</h2>
        {view === "student" && <form className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1">Topic<select name="topic" className={field} defaultValue={requestedTopic}>
            <option value="">All topics</option>{topics.map(topic => <option key={topic}>{topic}</option>)}
          </select></label>
          <label className="grid gap-1">Preferred time (PKT)<input key={String(query.start)} name="start" type="datetime-local" className={field}
            defaultValue={Number.isFinite(requestedTime) ? String(query.start) : ""} /></label>
          <button className={button}>Find sessions</button>
        </form>}
        {view === "student" && Number.isFinite(requestedTime) && !exactMatches.length && slots.length > 0 &&
          <p>No match at your preferred time. These slots are available later.</p>}
        {!slots.length && <p>No matching sessions available.</p>}
        {slots.map(slot => <article key={slot.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          <div><p className="font-semibold">{slot.topic} · {slot.mentor}</p>
            <p>{dateFormat.format(new Date(slot.starts_at))} · {slot.venue}</p></div>
          <form action={change.bind(null, view, view === "student" ? "book" : "remove_slot", slot.id)}>
            <button className={button}>{view === "student" ? "Book session" : "Remove slot"}</button>
          </form>
        </article>)}
      </section>
      <section className="glass-panel glass-form-inset space-y-3">
        <h2 className="text-xl font-semibold">{view === "student" ? "My sessions" : view === "mentor" ? "Assigned sessions" : "All sessions"}</h2>
        {!dashboard.sessions.length && <p>No sessions yet.</p>}
        {dashboard.sessions.map(session => {
          const start = Date.parse(session.starts_at);
          return <article key={session.id} className="space-y-2 border-t border-line pt-3">
            <p className="font-semibold">{session.topic} · {session.mentor}{session.student && " · " + session.student}</p>
            <p>{dateFormat.format(start)} · {session.venue} · <span className="capitalize">{session.status}</span></p>
            {session.status === "confirmed" && <div className="flex flex-wrap gap-2">
              {(view !== "student" || start > dashboard.now) && <form action={change.bind(null, view, view === "student" ? "cancel" : "admin_cancel", session.id)}>
                <button className={button}>Cancel session</button>
              </form>}
              {view !== "student" && start + 30 * 60_000 <= dashboard.now && <form action={change.bind(null, view, "complete", session.id)}>
                <button className={button}>Mark completed</button>
              </form>}
            </div>}
          </article>;
        })}
      </section>
    </>}
  </>;
}

