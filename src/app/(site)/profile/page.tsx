import { Suspense } from "react";
import Link from "next/link";
import { requireReader } from "@/lib/students/access";
import { getStudentProfile } from "@/lib/students/profile";
import { PhotoSettings } from "./photo-settings";
import { PasswordSettings } from "./password/password-settings";
import { ActiveDevices, type DeviceSession } from "./devices/active-devices";
import { ActionForm } from "@/components/staff/action-form";
import { saveNotificationPreferences } from "../notifications/actions";
import { PushNotificationSettings } from "../notifications/push-settings";
export const metadata = { title: "Profile settings" };
async function Content() {
  const { db } = await requireReader(),
    p = await getStudentProfile(db);
  const [{ data: verification, error: verificationError }, { data: preferences }, { data: pushKey, error: keyError }, { data: devices, error: devicesError }] = await Promise.all([
    db.rpc("student_verification_status"),
    db.rpc("my_notification_preferences"),
    db.rpc("web_push_public_key"),
    db.rpc("my_active_devices"),
  ]);
  if (devicesError || !Array.isArray(devices))
    throw new Error("Unable to load device security settings. Please retry.");
  if (verificationError && p.role === "student")
    throw new Error("Unable to check Student ID verification. Please retry.");
  const needsStudentVerification =
    p.role === "student" &&
    (verification?.status === "pending" || verification?.status === "submitted");
  return (
    <section className="glass-panel p-6 sm:p-10">
      <p className="text-sm font-medium text-accent">Your account</p>
      <h1 className="mt-3 text-3xl font-bold">Profile settings</h1>
      <dl className="my-7 space-y-4 text-sm">
        <div>
          <dt className="text-muted">Name</dt>
          <dd className="mt-1 break-words font-medium">{p.student_name}</dd>
        </div>
        {p.student_id && (
          <div>
            <dt className="text-muted">Student ID</dt>
            <dd className="mt-1">{p.student_id}</dd>
          </div>
        )}
        {p.student_id && <div>
          <dt className="text-muted">Verified email</dt>
          <dd className="mt-1 break-all">{p.verified_email}</dd>
        </div>}
        <div>
          <dt className="text-muted">Department</dt>
          <dd className="mt-1 break-words">{p.department || "Not specified"}</dd>
        </div>
        <div>
          <dt className="text-muted">Access</dt>
          <dd className="mt-1 capitalize">{p.role}</dd>
        </div>
      </dl>
      {needsStudentVerification && (
      <div className="mt-6 rounded-xl border border-line bg-surface-solid p-5">
        <h2 className="text-lg font-semibold">Student identity verification</h2>
        <p className="mt-2 text-sm text-muted">Email verification and Student Card verification are separate. Check your provisional deadline and review status.</p>
        <Link className="mt-3 inline-flex min-h-11 items-center py-2 font-medium text-accent" href="/profile/verification">Check verification status →</Link>
      </div>
      )}
      <PhotoSettings profile={p} />
      <PasswordSettings institutional={(p.role === "admin" || p.role === "university_admin") && !p.student_id} />
      <ActiveDevices devices={devices as DeviceSession[]} />
      <section className="mt-8 space-y-4" aria-labelledby="profile-notification-settings">
        <h2 id="profile-notification-settings" className="text-lg font-semibold">Notification settings</h2>
        <p className="text-sm text-muted">
          Important account, verification and admin alerts stay enabled. University updates are enabled by default.
          Notifications for every newly published note remain disabled for everyone.
        </p>
        <ActionForm action={saveNotificationPreferences} label="Save notification preferences">
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input name="notify_updates" type="checkbox" value="on"
              defaultChecked={preferences?.notify_updates !== false} className="h-5 w-5" />
            <span>University updates and opportunities</span>
          </label>
        </ActionForm>
        <PushNotificationSettings publicKey={!keyError && typeof pushKey === "string" ? pushKey : null} />
      </section>
      <div className="mt-8 rounded-xl border border-line p-5">
        <h2 className="text-lg font-semibold">My study library</h2>
        <p className="mt-2 text-sm text-muted">View bookmarks and track notes you have completed.</p>
        <Link href="/profile/library" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-accent">Open my library →</Link>
      </div>
      <div className="mt-8 border-t border-line pt-5">
        <Link
          href={p.role === "student" ? "/profile/contribute" : "/staff"}
          className="inline-flex min-h-11 items-center text-sm font-medium text-accent"
        >
          {p.role === "student"
            ? "Become a Contributor"
            : "Contributor Dashboard"}{" "}
          →
        </Link>
      </div>
    </section>
  );
}
export default function ProfilePage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-12">
      <Suspense fallback={<p role="status">Loading profile…</p>}>
        <Content />
      </Suspense>
    </main>
  );
}
