import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/staff";
import { ActionForm } from "@/components/staff/action-form";
import { assignContributorSemester } from "./actions";
export const metadata={ title:"Contributor semester permissions" };
async function FormPage() {
  await requireAdmin();
  return <section className="glass-panel p-6 sm:p-10">
    <Link href="/admin/contributors" className="text-sm text-accent">← Contributor management</Link>
    <h1 className="mt-5 font-heading text-3xl font-bold">Contributor semester permissions</h1>
    <p className="mt-4 text-sm leading-6 text-muted">
      Students can upload only to subjects within their verified university department
      and their current semester. Semester is not automatically inferred from the Student ID.
      Confirm it from the current student record before assigning.
    </p>
    <div className="mt-6 rounded-xl border border-line p-5">
      <ActionForm action={assignContributorSemester} label="Assign verified semester"
        confirm="Assign this semester to the verified student? They will be able to upload notes only for this semester and their verified department.">
        <label className="block text-sm font-medium">
          Verified Student ID
          <input name="student_id" required maxLength={18} className="vip-input mt-2"
            placeholder="CSC-26F-037" autoComplete="off" />
        </label>
        <label className="block text-sm font-medium">
          Current semester
          <select name="semester" required defaultValue="" className="vip-input mt-2">
            <option value="" disabled>Choose semester</option>
            {[1,2,3,4,5,6,7,8].map(n=><option key={n} value={n}>Semester {n}</option>)}
          </select>
        </label>
      </ActionForm>
    </div>
    <p className="mt-5 text-xs leading-5 text-muted">
      This changes only the student&apos;s recorded semester. Department is read from
      their verified roster profile, not typed by the contributor. Existing
      published notes and R2 files are preserved. Admin roles retain catalogue-level
      access across departments.
    </p>
  </section>;
}
export default function Page() {
 return <main className="mx-auto max-w-3xl px-4 py-14">
   <Suspense fallback={<p role="status">Checking admin access…</p>}><FormPage/></Suspense>
 </main>;
}
