import { Suspense } from "react";
import Link from "next/link";
import { requireReader } from "@/lib/students/access";
import { getStudentProfile } from "@/lib/students/profile";
import { ActionForm } from "@/components/staff/action-form";
import { applyContributor, updateContributorPhone } from "./actions";
import type { Application, ContributorEvent } from "@/lib/contributors/types";
export const metadata = { title: "Become a Contributor" };
async function Content() {
  const { db, role } = await requireReader();
  const [profile, result, verification, phoneStatus] = await Promise.all([
    getStudentProfile(db),
    db.rpc("my_applications"),
    db.rpc("student_verification_status"),
    db.rpc("my_contributor_phone_status"),
  ]);
  if (result.error)
    throw new Error("Unable to load applications. Please retry.");
  const isCardVerified = !verification.error && verification.data?.status === "verified";
  const { applications, events } = result.data as {
    applications: Application[];
    events: ContributorEvent[];
  };
  const active = applications.some(
    (a) => a.status === "pending" || a.status === "under_review",
  );
  return (
    <section className="glass-panel p-6 sm:p-10">
      <p className="text-sm font-medium text-accent">Share what you know</p>
      <h1 className="mt-3 text-3xl font-bold">Become a Contributor</h1>
      <p className="mt-4 leading-relaxed text-muted">
        Help students learn with your own notes. The team reviews every
        application, and only administrators publish notes.
      </p>
      <dl className="my-6 grid gap-4 rounded-xl border border-line p-5 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted">Name</dt>
          <dd className="mt-1 break-words">{profile.student_name}</dd>
        </div>
        <div>
          <dt className="text-muted">Student ID</dt>
          <dd className="mt-1 break-all">
            {profile.student_id || "Legacy staff account"}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Verified email</dt>
          <dd className="mt-1 break-all">{profile.verified_email}</dd>
        </div>
        <div>
          <dt className="text-muted">Department</dt>
          <dd className="mt-1">{profile.department || "Not specified"}</dd>
        </div>
      </dl>
      {role !== "student" ? (
        <p className="rounded-xl bg-accent/10 p-4">
          Your account has {role} permissions.{" "}
          <Link href="/staff" className="text-accent underline">
            Open your dashboard
          </Link>
          .
        </p>
      ) : !isCardVerified ? (
        <p role="status" className="rounded-xl border border-line p-5 text-sm">
          Your Student ID must be approved before you can apply as a contributor. You can view this page now, but the application is locked until verification.{" "}
          <Link href="/profile/verification" className="font-semibold text-accent underline">Verify your Student ID</Link>.
        </p>
      ) : active ? (
        <p role="status" className="rounded-xl bg-accent/10 p-4">
          Your application is under review. It has been received, and you do not need to submit it again.
        </p>
      ) : (
        <ActionForm action={applyContributor} label="Submit application">
          <label className="block text-sm font-medium">
            Phone number
            <input
              name="phone"
              type="tel"
              autoComplete="tel"
              required
              maxLength={11}
              minLength={11}
              inputMode="numeric"
              pattern="03[0-9]{9}"
              placeholder="03001234567"
              aria-describedby="phone-help"
              className="vip-input mt-2"
            />
          </label>
          <p id="phone-help" className="text-xs leading-relaxed text-muted">
            Used only by the team for application-related contact. Your phone
            number is never shown in the contributor directory.
          </p>
          <label className="block text-sm font-medium">
            Reason for applying <span className="text-muted">(optional)</span>
            <input
              name="reason"
              maxLength={1000}
              className="vip-input mt-2"
              placeholder="What would you like to contribute?"
            />
          </label>
          <p className="text-xs text-muted">
            You can reapply after a rejection or revocation. Only one pending application is allowed at a time.
          </p>
        </ActionForm>
      )}
      {applications.length > 0 && !phoneStatus.error && (
        <details className="contact-disclosure mt-8 rounded-xl border border-line p-5">
          <summary className="min-h-11 cursor-pointer py-3 text-lg font-semibold text-accent">
            {phoneStatus.data?.has_phone ? "Update contributor contact number" : "Add missing contributor contact number"}
          </summary>
          <p role="status" className="mt-3 text-sm text-muted">
            {phoneStatus.data?.has_phone
              ? `Current contact ends with ${phoneStatus.data.masked_phone?.slice(-4)}. To make changes, enter the current number first.`
              : "Your previous number was cleared due to a duplicate. No old number is required; your verified account can set a new unique number. Your contributor permissions remain unchanged."}
          </p>
          <div className="mt-5">
            <ActionForm action={updateContributorPhone} label="Confirm and update contact">
              {phoneStatus.data?.has_phone && (
                <label className="block text-sm font-medium">
                  Existing phone number
                  <input name="existing_phone" type="tel" autoComplete="off"
                    required maxLength={11} minLength={11} pattern="03[0-9]{9}"
                    inputMode="numeric" placeholder="03XXXXXXXXX" className="vip-input mt-2"/>
                </label>
              )}
              <label className="block text-sm font-medium">
                New unique 11-digit phone number
                <input name="phone" type="tel" autoComplete="tel"
                  required maxLength={11} minLength={11} pattern="03[0-9]{9}"
                  inputMode="numeric" placeholder="03001234567" className="vip-input mt-2"/>
              </label>
              <p className="text-xs leading-relaxed text-muted">
                Only authorized users may change contact details. An old-number match checks our record, but does not prove SIM ownership. Do not share your OTP or use someone else’s number.
              </p>
            </ActionForm>
          </div>
        </details>
      )}
      {applications.length > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold">Application history</h2>
          <ul className="mt-4 divide-y divide-line">
            {applications.map((a) => (
              <li key={a.id} className="py-4 text-sm">
                <p className="font-medium capitalize">
                  {a.status.replaceAll("_", " ")}{" "}
                  <span className="ml-2 font-normal text-muted">
                    {new Date(a.created_at).toLocaleDateString("en-GB", {
                      timeZone: "Asia/Karachi",
                    })}
                  </span>
                </p>
                {a.decision_reason && (
                  <p className="mt-2 break-words text-muted">
                    {a.decision_reason}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {events.length > 0 && (
        <details className="mt-6">
          <summary className="min-h-11 cursor-pointer py-3 text-sm text-accent">
            Review timeline
          </summary>
          <ul className="space-y-3 text-sm">
            {events.map((e, i) => (
              <li key={i} className="break-words">
                <span className="capitalize">
                  {e.action.replaceAll("_", " ")}
                </span>{" "}
                ·{" "}
                {new Date(e.created_at).toLocaleDateString("en-GB", {
                  timeZone: "Asia/Karachi",
                })}
                {e.reason && ` — ${e.reason}`}
              </li>
            ))}
          </ul>
        </details>
      )}
      <Link
        href="/profile"
        className="mt-8 inline-flex min-h-11 items-center text-sm text-accent"
      >
        ← Profile settings
      </Link>
    </section>
  );
}
export default function ApplyPage() {
  return (
    <main className="view-page view-profile mx-auto w-full max-w-3xl px-4 py-12">
      <Suspense fallback={<p role="status">Loading your application…</p>}>
        <Content />
      </Suspense>
    </main>
  );
}
