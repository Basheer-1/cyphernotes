"use client";
import { useActionState } from "react";
import { completePasswordSetup, type SetupState } from "./actions";
const input = "mt-2 min-h-12 w-full rounded-xl border border-line bg-background px-4 py-3 text-foreground";
export function PasswordSetupForm() {
  const [state, action, pending] = useActionState(completePasswordSetup, {} as SetupState);
  return <form action={action} className="space-y-4">
    <label className="block text-sm font-medium">Create password
      <input className={input} name="password" type="password" autoComplete="new-password"
        minLength={12} maxLength={128} required />
    </label>
    <label className="block text-sm font-medium">Confirm password
      <input className={input} name="confirm" type="password" autoComplete="new-password"
        minLength={12} maxLength={128} required />
    </label>
    <p className="text-xs text-muted">At least 12 characters. Use a unique password; do not share it with anyone.</p>
    <button type="submit" disabled={pending}
      className="min-h-12 w-full rounded-xl bg-accent-fill px-6 py-3 font-semibold text-white disabled:opacity-50">
      {pending ? "Saving securely…" : "Save password & continue"}
    </button>
    <p role="alert" className="text-sm text-red-500">{state.error}</p>
  </form>;
}
