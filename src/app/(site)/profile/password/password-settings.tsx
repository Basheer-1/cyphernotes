"use client";
import { useActionState } from "react";
import Link from "next/link";
import { changeStudentPassword, type PasswordState } from "./actions";

const initial: PasswordState = {};
const input = "mt-2 min-h-11 w-full rounded-xl border border-line bg-background px-4 py-3 text-foreground";

export function PasswordSettings({ institutional = false }: { institutional?: boolean }) {
  const [state, action, pending] = useActionState(changeStudentPassword, initial);
  return (
    <section className="mt-8 space-y-4 rounded-xl border border-line p-5" aria-labelledby="profile-password-settings">
      <h2 id="profile-password-settings" className="text-lg font-semibold">Password & account security</h2>
      <p className="text-sm text-muted">
        Change your password securely using your current password. Your Student ID,
        Student Card status, bookmarks and contributions will not change.
      </p>
      <form action={action} className="space-y-3">
        <label className="block text-sm font-medium">Current password
          <input type="password" name="current_password" required autoComplete="current-password" className={input} />
        </label>
        <label className="block text-sm font-medium">New password
          <input type="password" name="new_password" required minLength={12} maxLength={128} autoComplete="new-password" className={input} />
        </label>
        <label className="block text-sm font-medium">Confirm new password
          <input type="password" name="confirm_password" required minLength={12} maxLength={128} autoComplete="new-password" className={input} />
        </label>
        <button disabled={pending} className="min-h-11 rounded-xl bg-accent-fill px-5 py-2 font-semibold text-white disabled:opacity-50">
          {pending ? "Updating password…" : "Change password"}
        </button>
        <p role="status" aria-live="polite" className="text-sm text-muted">
          {state.error || state.success}
        </p>
      </form>
      {!institutional && <p className="text-sm text-muted">
        Forgot your password or have not set one? Sign out, then choose <strong>Forgot password / First-time setup</strong>
        on the sign-in screen. After entering your emailed code, expand
        <strong> Set or reset password</strong> to create a new one.{" "}
        <Link href="/recover" className="text-accent underline">Email inaccessible? Request recovery.</Link>
      </p>}
      {institutional && <p className="text-sm text-muted">For institutional administrator password recovery, contact the SMIUNotes account owner. Email OTP recovery is not enabled for this account.</p>}
    </section>
  );
}
