import { formatDatePK } from "@/lib/date-format";
import { Suspense } from "react";
import Link from "next/link";
import { requireUpdatesAdmin } from "@/lib/updates/auth";
import { ActionForm } from "@/components/staff/action-form";
import { assignUpdatesEditor } from "@/app/(site)/updates/actions";
export const metadata = { title: "Manage Updates Editors", robots:{index:false,follow:false} };
async function EditorAdmin() {
  const actor=await requireUpdatesAdmin();
  const {data,error}=await actor.db.rpc("admin_updates_editor_list");
  if(error)throw new Error("Unable to load Updates Editors.");
  const editors=(data??[]) as Array<{user_id:string;student_id:string|null;student_name:string|null;assigned_at:string}>;
  return <main className="mx-auto max-w-4xl space-y-6 px-4 py-12 sm:py-16">
    <section className="glass-panel p-6 sm:p-10">
      <Link href="/admin" className="text-sm text-accent">← Admin dashboard</Link>
      <h1 className="mt-5 font-heading text-3xl font-bold">Updates Editors & permissions</h1>
      <p className="mt-3 text-muted">The Updates Editor role is separate from Contributor. Students can hold both roles simultaneously. Editors prepare private drafts; only administrators can publish or pin notices.</p>
      <div className="mt-6"><Link href="/updates/manage" className="font-semibold text-accent">Open editorial newsroom →</Link></div>
    </section>
    <section className="glass-panel p-6 sm:p-8">
      <h2 className="text-xl font-semibold">Grant or revoke role</h2>
      <p className="mt-2 text-sm text-muted">Enter a verified student&apos;s ID. Other roles, notes and account permissions will remain unchanged.</p>
      <div className="mt-5">
        <ActionForm action={assignUpdatesEditor} label="Apply role change" confirm="Change this student's Updates Editor permission?">
          <label className="block text-sm font-medium">Verified Student ID
            <input name="student_id" required minLength={5} maxLength={30} placeholder="CSC-26F-027"
              autoComplete="off" className="mt-2 min-h-11 w-full rounded-xl border border-line bg-surface-solid px-3"/>
          </label>
          <label className="block text-sm font-medium">Action
            <select name="action" defaultValue="grant" className="mt-2 min-h-11 w-full rounded-xl border border-line bg-surface-solid px-3">
              <option value="grant">Grant Updates Editor</option>
              <option value="revoke">Revoke Updates Editor</option>
            </select>
          </label>
        </ActionForm>
      </div>
    </section>
    <section className="glass-panel p-6 sm:p-8">
      <h2 className="text-xl font-semibold">Assigned editors ({editors.length})</h2>
      {editors.length?<div className="mt-4 divide-y divide-line">
        {editors.map(e=><div key={e.user_id} className="py-4">
          <p className="font-semibold">{e.student_name||"Verified account"}</p>
          <p className="mt-1 text-sm text-muted">{e.student_id||"Student ID not found"} · Assigned {formatDatePK(e.assigned_at)}</p>
        </div>)}
      </div>:<p className="mt-4 text-sm text-muted">No Updates Editors assigned. Only administrators can currently publish notices.</p>}
    </section>
  </main>;
}
export default function AdminUpdatesPage() {
  return <Suspense fallback={<p role="status" className="p-10 text-center text-muted">Checking admin permissions…</p>}><EditorAdmin/></Suspense>;
}
