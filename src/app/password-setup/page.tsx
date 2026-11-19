import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AccessBackdrop } from "@/components/layout/access-backdrop";
import { PasswordSetupForm } from "./password-setup-form";
import { studentLogout } from "@/app/verify/actions";

export const metadata = { title: "Secure your account | SMIUNotes", robots: { index: false, follow: false } };

async function Setup() {
  const db = await createClient();
  const { data: { user }, error: userError } = await db.auth.getUser();
  if (userError || !user) redirect("/verify");
  const { data: required, error: checkError } = await db.rpc("student_password_setup_required");
  if (checkError) throw new Error("Unable to check account security. Try again.");
  if (required !== true) redirect("/");
  return <AccessBackdrop>
    <main className="mx-auto w-full max-w-lg">
      <section role="dialog" aria-modal="true" aria-labelledby="mandatory-password-title"
        className="glass-panel access-card w-full space-y-5 p-6 shadow-xl sm:p-9">
        <p className="text-sm font-semibold text-accent">SMIUNotes · Account security</p>
        <h1 id="mandatory-password-title" className="font-heading text-3xl font-bold">Create your password</h1>
        <p className="text-muted">Your account now uses Student ID and password for sign-in. Create a secure password to continue using SMIUNotes. Your existing verification status and content are unchanged.</p>
        <PasswordSetupForm />
        <form action={studentLogout} className="border-t border-line pt-4">
          <button className="text-sm font-medium text-accent underline" type="submit">Sign out of this device</button>
        </form>
        <p className="text-xs text-muted">For account security, other pages are unavailable until password setup is complete. If you cannot access this account, sign out and use account recovery.</p>
      </section>
    </main>
  </AccessBackdrop>;
}
export default function PasswordSetupPage() {
  return <Suspense fallback={<p role="status" className="p-8 text-center text-muted">Checking account security…</p>}><Setup /></Suspense>;
}
