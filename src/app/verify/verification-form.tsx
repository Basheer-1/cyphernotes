"use client";
import { useActionState, useEffect, useState } from "react";
import {
  sendStudentOtp,
  verifyStudentOtp,
  type VerificationState,
} from "./actions";
const initial: VerificationState = {};
const input =
  "mt-2 min-h-12 w-full rounded-xl border border-line bg-background px-4 py-3";
export function VerificationForm({
  enabled,
  hasChallenge,
}: {
  enabled: boolean;
  hasChallenge: boolean;
}) {
  const [sending, send, pendingSend] = useActionState(sendStudentOtp, initial);
  const [verification, verify, pendingVerify] = useActionState(
    verifyStudentOtp,
    initial,
  );
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    if (!sending.retryAt) return;
    const tick = () =>
      setRemaining(
        Math.max(0, Math.ceil((sending.retryAt! - Date.now()) / 1000)),
      );
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [sending.retryAt]);
  return (
    <div className="space-y-6">
      {!enabled && (
        <p
          role="status"
          className="rounded-xl border border-line p-4 text-muted"
        >
          Student verification is awaiting secure email enrollment. Please
          contact the team for support.
        </p>
      )}
      <form action={send} className="space-y-4">
        <label className="block font-medium">
          Student ID
          <input
            name="student_id"
            required
            maxLength={32}
            pattern="[A-Za-z0-9][A-Za-z0-9-]{0,31}"
            autoComplete="username"
            autoCapitalize="characters"
            className={input}
            aria-describedby="student-help"
          />
        </label>
        <p id="student-help" className="text-sm text-muted">
          Use your approved university ID. Codes go only to the email
          independently registered for that ID; you cannot enter or change an
          email here.
        </p>
        <button
          disabled={!enabled || pendingSend || pendingVerify || remaining > 0}
          className="min-h-12 rounded-xl bg-accent-fill px-6 py-3 font-semibold text-white disabled:opacity-50"
        >
          {pendingSend
            ? "Requesting…"
            : remaining > 0
              ? `Resend available in ${remaining}s`
              : sending.sent || hasChallenge
                ? "Resend code"
                : "Send verification code"}
        </button>
        <p role="status" aria-live="polite" className="text-sm text-muted">
          {sending.error || sending.message}
        </p>
      </form>
      {(sending.sent || hasChallenge) && (
        <form action={verify} className="space-y-4">
          <label className="block font-medium">
            Email verification code
            <input
              name="code"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              minLength={6}
              maxLength={6}
              className={input}
              aria-describedby="otp-help"
            />
          </label>
          <p id="otp-help" className="text-sm text-muted">
            Enter the six-digit code within 5 minutes. Each code can be used
            once. Request a fresh code if verification fails.
          </p>
          <button
            disabled={pendingVerify || pendingSend}
            className="min-h-12 rounded-xl bg-accent-fill px-6 py-3 font-semibold text-white disabled:opacity-50"
          >
            {pendingVerify ? "Verifying…" : "Verify and continue"}
          </button>
          <p role="status" aria-live="polite" className="text-sm text-muted">
            {verification.error}
          </p>
        </form>
      )}
    </div>
  );
}
