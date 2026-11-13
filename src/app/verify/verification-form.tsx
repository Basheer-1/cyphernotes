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
  const [registrationOpen, setRegistrationOpen] = useState(false);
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
          Already registered? Enter your Student ID and select Send verification code.
          The code goes only to your previously linked email. No email address is required here.
        </p>
        <button
          type="button"
          aria-expanded={registrationOpen}
          aria-controls="registration-email"
          onClick={() => setRegistrationOpen((v) => !v)}
          className="flex min-h-12 w-full items-center justify-between rounded-xl border border-accent/20 bg-accent/5 px-4 py-3 text-left text-sm font-medium text-accent"
        >
          {registrationOpen ? "First-time email registration" : "New student? Register your email"}{" "}
          <span aria-hidden="true">{registrationOpen ? "−" : "+"}</span>
        </button>
        {registrationOpen && (
          <div
            id="registration-email"
            className="space-y-2 rounded-xl border border-line p-4"
          >
            <label className="block text-sm font-medium">
              Your email
              <input
                name="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                type="email"
                required
                maxLength={254}
                autoComplete="email"
                className={input}
                aria-describedby="registration-help"
              />
            </label>
            <p id="registration-help" className="text-sm text-muted">
              Only use this option to register a Student ID for the first time. If your Student ID is already registered, close this section and sign in with the existing linked email. If the account belongs to you but the linked email is inaccessible, request account recovery. Never register using another student’s ID. OTP only confirms email access; Student Card approval is separate.
            </p>
            <a href="/recover" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent underline">Already registered but cannot access your email? Request recovery</a>
          </div>
        )}
        {registrationOpen && <button type="button"
          onClick={() => {setRegistrationOpen(false);setEmail("");}}
          className="text-sm font-medium text-accent underline">
          Already registered? Return to Student ID sign-in
        </button>}
        <button
          disabled={!enabled || pendingSend || pendingVerify || remaining > 0}
          className="w-full min-h-12 rounded-xl bg-accent-fill px-6 py-3 font-semibold text-white disabled:opacity-50"
        >
          {pendingSend
            ? "Requesting…"
            : remaining > 0
              ? `Resend available in ${remaining}s`
              : sending.sent || hasChallenge
                ? "Resend code"
                : "Send verification code"}
        </button>
        <p className="text-sm text-muted">Didn’t receive the email OTP? Check your Spam/Junk and Promotions folders, then request a new code if needed.</p>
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
            className="w-full min-h-12 rounded-xl bg-accent-fill px-6 py-3 font-semibold text-white disabled:opacity-50"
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
