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
  // Keep these fields available for resend; successful Server Actions reset
  // uncontrolled form inputs in React. Never persist them in browser storage.
  const [id, setId] = useState("");
  const [email, setEmail] = useState("");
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
          Student registration is awaiting release approval and email setup.
          Please contact the team for support.
        </p>
      )}
      <form action={send} className="space-y-4">
        <label className="block font-medium">
          Student ID
          <input
            name="student_id"
            value={id}
            onChange={(event) => setId(event.target.value)}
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
          Use your approved university ID. For a returning account, codes go
          only to the previously verified email.
        </p>
        <label className="block font-medium">
          First-time registration email{" "}
          <span className="text-sm text-muted">
            (leave blank for returning login)
          </span>
          <input
            name="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            type="email"
            maxLength={254}
            autoComplete="email"
            className={input}
            aria-describedby="registration-help"
          />
        </label>
        <p id="registration-help" className="text-sm text-muted">
          For an unclaimed ID, use an email you control. Nothing is permanently
          linked until its OTP is verified. For an existing account or
          admin-assisted recovery, this field cannot change the destination.
        </p>
        <p className="rounded-xl border border-line p-3 text-sm text-muted">
          Email verification proves mailbox control, not Student ID ownership. A
          person who knows another student’s unclaimed ID can claim it using an
          email they control. Please use only your own ID. Disputed claims
          require administrator review.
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
