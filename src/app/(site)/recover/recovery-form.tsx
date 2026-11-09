"use client";
import { useActionState } from "react";
import {
  requestStudentRecovery,
  type VerificationState,
} from "@/app/verify/actions";
const input =
  "mt-2 min-h-12 w-full rounded-xl border border-line bg-background px-4 py-3";
export function RecoveryForm() {
  const [state, action, pending] = useActionState(
    requestStudentRecovery,
    {} as VerificationState,
  );
  return (
    <form action={action} className="space-y-5">
      <label className="block">
        Student ID
        <input
          name="student_id"
          required
          maxLength={32}
          className={input}
          autoComplete="username"
        />
      </label>
      <label className="block">
        Contact email
        <input
          name="email"
          type="email"
          required
          maxLength={254}
          className={input}
          autoComplete="email"
        />
      </label>
      <label className="block">
        Explain the lost mailbox or disputed claim
        <textarea
          name="details"
          required
          minLength={10}
          maxLength={2000}
          rows={5}
          className={input}
          aria-describedby="recovery-help"
        />
      </label>
      <p id="recovery-help" className="text-sm text-muted">
        Do not send passwords, OTPs or identity-document copies. The team will
        independently review your request; submitting this form does not verify
        Student ID ownership or change an account.
      </p>
      <button
        disabled={pending}
        className="min-h-12 rounded-xl bg-accent-fill px-6 py-3 font-semibold text-white disabled:opacity-50"
      >
        {pending ? "Submitting…" : "Request review"}
      </button>
      <p role="status" aria-live="polite" className="text-sm text-muted">
        {state.message || state.error}
      </p>
    </form>
  );
}
