import { Suspense } from "react";
import Link from "next/link";
import { requireReader } from "@/lib/students/access";
import { ActionForm } from "@/components/staff/action-form";
import { uploadStudentCard } from "./actions";

export const metadata = { title: "Verify Student ID", robots: { index: false, follow: false } };
async function Verification() {
  const { db } = await requireReader();
  const { data: check, error } = await db.rpc("student_card_status");
  if (error || !check) throw new Error("Unable to load verification. Please retry.");
  const status = String(check.status);
  const deadline = typeof check.expires_at === "string" ? new Date(check.expires_at) : null;
  const withinWindow = deadline && deadline.getTime() > Date.now();
  return (
    <section className="glass-panel p-6 sm:p-10">
      <p className="text-sm text-accent">Student identity</p>
      <h1 className="mt-3 text-3xl font-bold">Verify your Student ID</h1>
      {status === "approved" ? (
        <p className="mt-5 rounded-xl border border-line p-4">Your student identity is verified.</p>
      ) : (
        <>
          <p className="mt-4 text-muted">
            Email OTP confirms that you control your email address, not that the Student ID belongs to you.
            Upload the front of your university Student Card for administrator review.
            Cover unrelated personal details, but leave your name, photo and Student ID visible.
          </p>
          <p className="mt-4 rounded-xl border border-line p-4 text-sm">
            {check.submitted ? "Your card is awaiting admin review." :
            status === "rejected" ? "The previous card was rejected. You can submit another before the deadline." :
            "Your account has temporary access for 72 hours from registration."}
          </p>
          {deadline && (
            <p className="mt-3 text-sm text-muted">Deadline: {deadline.toLocaleString("en-GB",{timeZone:"Asia/Karachi"})} (Pakistan time)</p>
          )}
          {status === "rejected" && check.reason && <p className="mt-2 text-sm text-muted">Review: {check.reason}</p>}
          {!check.submitted && withinWindow && (
            <div className="mt-6">
              <ActionForm action={uploadStudentCard} label="Submit Student Card">
                <label className="block text-sm font-medium">
                  Student Card image
                  <input className="vip-input mt-2" type="file" name="card"
                    accept="image/jpeg,image/png,image/webp" required />
                </label>
                <p className="text-xs text-muted">JPG, PNG or WebP. Maximum 3 MB. Private, admin-only review.</p>
              </ActionForm>
            </div>
          )}
          {!withinWindow && !check.submitted && (
            <p className="mt-5 text-sm text-muted">The 72-hour window has ended. Contact the admin team for a new verification review.</p>
          )}
        </>
      )}
      <Link href="/" className="mt-8 inline-flex min-h-11 items-center rounded-xl border border-line px-5 py-3 text-sm font-medium text-accent">
        {status === "approved" ? "Back to CypherNotes" : "Later — continue to website"}
      </Link>
    </section>
  );
}
export default function CardPage() {
 return <main className="mx-auto w-full max-w-2xl px-4 py-12">
   <Suspense fallback={<p role="status" className="p-4">Loading verification…</p>}><Verification /></Suspense>
 </main>;
}
