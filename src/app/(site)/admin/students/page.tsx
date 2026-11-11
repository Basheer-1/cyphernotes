import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/staff/action-form";
import { inputClass } from "@/components/staff/fields";
import { reviewRecovery } from "./actions";
import { StudentManagement } from "./student-management";
export const metadata = {
  title: "Student access and recovery",
  robots: { index: false, follow: false },
};
type Recovery = {
  id: string;
  student_id: string;
  contact_email: string;
  details: string;
  created_at: string;
};
async function Students() {
  await requireAdmin();
  const db = await createClient();
  const { data, error } = await db.rpc("admin_student_recovery_queue");
  if (error)
    throw new Error(
      "Student administration is unavailable. Check migration/setup and retry.",
    );
  const requests = (data ?? []) as Recovery[];
  return (
    <div className="space-y-6">
      <section className="glass-panel space-y-5 p-6 sm:p-10">
        <Link href="/admin" className="text-accent">
          Back to dashboard
        </Link>
        <h1 className="font-heading text-3xl font-bold">
          Student access and recovery
        </h1>
        <p className="text-muted">
          Email OTP proves mailbox control, not Student ID ownership. Review
          disputed claims independently; knowledge of an ID/name alone is not
          evidence.
        </p>
        <Link href="/admin/students/verification" className="inline-flex min-h-11 items-center rounded-xl bg-accent-fill px-5 py-3 font-medium text-white">Review Student Cards and provisional accounts</Link>
        <Link href="/admin/students/cards" className="inline-flex min-h-11 items-center rounded-xl border border-line px-5 py-3 font-medium text-accent">Stored Student Card evidence</Link>
        <StudentManagement />
      </section>
      <section className="glass-panel space-y-5 p-6 sm:p-10">
        <h2 className="text-xl font-semibold">Pending recovery reviews</h2>
        <p className="text-sm text-muted">
          Oldest 50 pending requests. Use the ID lookup above to review a
          student’s status. Mark handled requests reviewed to show the next
          ones.
        </p>
        {!requests.length && <p>No pending requests.</p>}
        {requests.map((r) => (
          <article
            key={r.id}
            className="space-y-4 break-words rounded-xl border border-line p-4"
          >
            <h3 className="font-semibold">Student ID: {r.student_id}</h3>
            <p className="text-sm">Contact: {r.contact_email}</p>
            <p className="whitespace-pre-wrap text-sm text-muted">
              {r.details}
            </p>
            <ActionForm action={reviewRecovery} label="Mark reviewed">
              <input type="hidden" name="id" value={r.id} />
              <label className="block text-sm">
                Review outcome
                <input
                  name="reason"
                  required
                  minLength={5}
                  maxLength={500}
                  className={inputClass}
                />
              </label>
            </ActionForm>
          </article>
        ))}
      </section>
    </div>
  );
}
export default function StudentsPage() {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-16">
      <Suspense fallback={<p role="status">Checking administrator access…</p>}>
        <Students />
      </Suspense>
    </main>
  );
}
