import { formatDateTimePK } from "@/lib/date-format";
import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/staff/action-form";
import { reviewStudentCard } from "./actions";
export const metadata = { title: "Student Card reviews", robots: { index: false, follow: false } };
type Request = {
  student_id: string; student_name: string; department: string | null;
  verified_email: string | null; account_status: string; verification_status: string;
  provisional_until: string | null; claim_generation: number;
  object_path: string | null; submitted_at: string | null;
};
async function Queue() {
  await requireAdmin();
  const db = await createClient();
  const { data, error } = await db.rpc("admin_verification_queue");
  if (error) throw new Error("Unable to load student verification queue.");
  return <section className="glass-panel space-y-6 p-6 sm:p-10">
    <Link href="/admin/students" className="text-accent">← Student management</Link>
    <h1 className="text-3xl font-bold">Student identity reviews</h1>
    <Link href="/admin/students/cards" className="inline-flex min-h-11 items-center rounded-xl border border-line px-5 py-3 text-sm font-semibold text-accent">View Student Card review history →</Link>
    <p className="text-sm text-muted">
      Email OTP proves mailbox control only. Compare the Student Card with trusted university records.
      Never approve a Student ID just because someone knows the name or number.
      Before approval, compare the name, Student ID and university application email against a trusted institutional record whenever available. Do not rely on a user-uploaded image or email OTP alone. For mismatched or unreadable cards, request a corrected submission. This resets the card form and grants a fresh 72-hour provisional window without banning the account. Independently verify ownership against trusted university records; a photograph or email OTP alone is insufficient.
    </p>
    {(data as Request[] ?? []).length === 0 && <p>No verification requests currently need review.</p>}
    {(data as Request[] ?? []).map((row) => <article key={row.student_id}
      className="space-y-4 rounded-xl border border-line bg-surface-solid p-5">
      <h2 className="break-words text-xl font-semibold">{row.student_name}</h2>
      <p className="break-all text-sm">{row.student_id} · {row.department || "No department"}</p>
      <p className="break-all text-sm text-muted">{row.verified_email || "Email association cleared"}</p>
      <p className="text-sm capitalize">Status: {row.verification_status} · {row.account_status}</p>
      {row.provisional_until && <p className="text-sm text-muted">
        Deadline: {formatDateTimePK(row.provisional_until)}
      </p>}
      {row.object_path && ["submitted","expired"].includes(row.verification_status) && <>
        <p className="text-sm font-medium">Private Student Card — admin review only</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt="Private Student Card submitted for identity review"
          src={`/api/admin/student-card/${encodeURIComponent(row.student_id)}`}
          className="max-h-72 rounded-xl border border-line object-contain" />
      </>}
      {row.verification_status === "submitted" &&
        row.provisional_until ? (
        <ActionForm action={reviewStudentCard} label="Record identity review"
          confirm="Confirm you independently checked the student identity before recording this decision.">
          <input type="hidden" name="student_id" value={row.student_id} />
          <input type="hidden" name="generation" value={row.claim_generation} />
          <label className="block text-sm">Decision
            <select name="decision" required defaultValue="" className="vip-input mt-2">
              <option value="" disabled>Select</option>
              <option value="approved">Approve verified Student ID</option>
              <option value="rejected">Request corrected Student Card (keep account active)</option>
            </select>
          </label>
          <label className="block text-sm">Review notes
            <textarea name="reason" required minLength={5} maxLength={500} rows={2}
              className="vip-input mt-2" />
          </label>
        </ActionForm>
      ) : (
        <p className="text-sm text-muted">
          {row.verification_status === "pending" ? "Waiting for a Student Card upload." :
          "Use Student Management to investigate, ban or authorize recovery."}
        </p>
      )}
    </article>)}
  </section>;
}
export default function StudentReviewPage() {
 return <main className="mx-auto max-w-4xl px-4 py-12">
  <Suspense fallback={<p role="status">Loading verification reviews…</p>}><Queue /></Suspense>
 </main>;
}
