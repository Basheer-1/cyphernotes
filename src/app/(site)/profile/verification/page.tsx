import { Suspense } from "react";
import Link from "next/link";
import { requireReader } from "@/lib/students/access";
import { getStudentProfile } from "@/lib/students/profile";
import { ActionForm } from "@/components/staff/action-form";
import { submitVerificationCard } from "./actions";
export const metadata = { title: "Verify Student ID", robots: { index: false, follow: false } };

async function Content() {
  const reader = await requireReader();
  const [profile, result] = await Promise.all([
    getStudentProfile(reader.db),
    reader.db.rpc("student_verification_status"),
  ]);
  if (result.error) throw new Error("Verification status unavailable.");
  const status = result.data as {
    status: string;
    expires_at: string | null;
    has_card: boolean;
  } | null;
  return (
    <section className="glass-panel space-y-6 p-6 sm:p-10">
      <p className="text-sm font-medium text-accent">Secure student verification</p>
      <h1 className="font-heading text-3xl font-bold">Verify your Student ID</h1>
      <p className="text-muted">Email OTP verifies your email address, not your Student ID. Upload your own SMIU Student Card so an administrator can check your identity.</p>
      <dl className="rounded-xl border border-line p-4 text-sm">
        <div><dt className="text-muted">Student ID</dt><dd>{profile.student_id}</dd></div>
        <div className="mt-3"><dt className="text-muted">Department</dt><dd>{profile.department ?? "Not specified"}</dd></div>
        <div className="mt-3"><dt className="text-muted">Verification</dt><dd className="capitalize">{status?.status ?? "Unavailable"}</dd></div>
        {status?.expires_at && <div className="mt-3"><dt className="text-muted">Provisional access ends</dt><dd>{new Date(status.expires_at).toLocaleString("en-PK", { timeZone: "Asia/Karachi" })} PKT</dd></div>}
      </dl>
      {status?.status === "verified" ? (
        <p role="status" className="rounded-xl border border-line p-4">Your student identity has been approved. You can continue using SMIU Notes.</p>
      ) : status?.status === "submitted" ? (
        <p role="status" className="rounded-xl border border-line p-4">Your card is awaiting administrator review. You retain provisional access until the deadline.</p>
      ) : status?.status === "pending" ? (
        <ActionForm action={submitVerificationCard} label="Submit Student Card">
          <label className="block text-sm font-medium">
            Student Card image (front side)
            <input name="card" type="file" accept="image/jpeg,image/png,image/webp" required
              className="mt-2 block w-full rounded-xl border border-line p-4" />
          </label>
          <p className="text-sm text-muted">Max 2.5 MB. You may cover the photograph on your card for privacy. Keep your name, Student ID and any university-issued identifying details clearly readable. Only authorized administrators can view the upload, and the image is retained for future identity review. You may request deletion through Contact. Do not upload someone else&apos;s card.</p>
        </ActionForm>
      ) : <p className="text-muted">Sign in again or contact an administrator if your provisional access has expired.</p>}
      <div className="flex flex-wrap gap-5">
        <Link href="/" className="inline-flex min-h-11 items-center rounded-xl border border-line px-4 py-3 text-accent">
          {status?.status === "pending" ? "Verify later — continue for now" : "Proceed to Website"}
        </Link>
        <Link href="/contact" className="inline-flex min-h-11 items-center py-3 text-accent">Need help?</Link>
      </div>
    </section>
  );
}
export default function VerificationPage() {
  return <main className="view-page view-profile mx-auto w-full max-w-2xl px-4 py-12">
    <Suspense fallback={<p role="status">Loading verification…</p>}><Content /></Suspense>
  </main>;
}
