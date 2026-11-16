import { Suspense } from "react";
import Link from "next/link";
import { requireReader } from "@/lib/students/access";
import { ActionForm } from "@/components/staff/action-form";
import { readNotification, clearNotifications, saveNotificationPreferences } from "./actions";
export const metadata = { title: "Notifications", robots: { index: false, follow: false } };
type Notification = {
  id:string; category:string; title:string; message:string; href:string;
  created_at:string; read_at:string|null;
};
async function Content() {
  const { db } = await requireReader();
  const [{data,error},{data:preferences,error:prefError}] = await Promise.all([
    db.rpc("my_member_notifications"),
    db.rpc("my_notification_preferences"),
  ]);
  if (error || prefError) throw new Error("Notifications are unavailable. Please try again.");
  const items = (data?.items ?? []) as Notification[];
  return <section className="glass-panel space-y-6 p-6 sm:p-10">
    <Link href="/" className="text-sm text-accent">← Home</Link>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="font-heading text-3xl font-bold">Notifications</h1>
      {items.length > 0 && <ActionForm action={clearNotifications} label="Clear all notifications" confirm="Clear all notifications from your inbox? This cannot be undone." />}
    </div>
    <p className="text-sm text-muted">
      New university announcements, notes, verification decisions, contributor requests and account activity.
      This inbox is available only to signed-in members.
    </p>
    <details className="rounded-xl border border-line p-4 sm:p-5">
      <summary className="cursor-pointer text-sm font-semibold text-foreground">Notification settings</summary>
      <p className="mt-3 text-sm text-muted">
        Choose which announcements appear in your bell. Student Card verification,
        contributor decisions, account security and administrative approval requests
        always stay enabled.
      </p>
      <div className="mt-4">
        <ActionForm action={saveNotificationPreferences} label="Save notification settings">
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input name="notify_updates" type="checkbox" value="on"
              defaultChecked={preferences?.notify_updates !== false}
              className="h-5 w-5" />
            <span>New university updates and opportunities</span>
          </label>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input name="notify_notes" type="checkbox" value="on"
              defaultChecked={preferences?.notify_notes !== false}
              className="h-5 w-5" />
            <span>New published study notes</span>
          </label>
        </ActionForm>
      </div>
      <p className="mt-3 text-xs text-muted">In-app alerts only. No email, phone or browser push notifications are sent.</p>
    </details>
    {!items.length && <p className="rounded-xl border border-line p-5 text-muted">No notifications yet.</p>}
    <div className="space-y-4">
      {items.map(item => <article key={item.id}
        className="space-y-3 rounded-xl border border-line bg-surface-solid p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2"><h2 className="break-words font-semibold">{item.title}</h2><span className="rounded-full border border-line px-2 py-1 text-[11px] capitalize text-muted">{item.category}</span></div>
          <span className="text-xs text-muted">{item.read_at ? "Read" : "New"}</span>
        </div>
        <p className="text-sm text-muted">{item.message}</p>
        <p className="text-xs text-muted">{new Date(item.created_at).toLocaleString("en-PK",{timeZone:"Asia/Karachi"})} PKT</p>
        <div className="flex flex-wrap items-center gap-4">
          <Link href={item.href} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent">View details →</Link>
          {!item.read_at && <ActionForm action={readNotification} label="Mark read">
            <input type="hidden" name="notification_id" value={item.id}/>
          </ActionForm>}
        </div>
      </article>)}
    </div>
  </section>;
}
export default function NotificationsPage() {
  return <main className="mx-auto max-w-3xl px-4 py-12">
    <Suspense fallback={<p role="status">Loading notifications…</p>}><Content/></Suspense>
  </main>;
}
