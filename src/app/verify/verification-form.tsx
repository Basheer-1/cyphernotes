"use client";
import { useActionState, useEffect, useState } from "react";
import {
  sendStudentOtp, signInStudentPassword, verifyStudentOtp,
  type VerificationState,
} from "./actions";

const initial: VerificationState = {};
const input = "mt-2 min-h-12 w-full rounded-xl border border-line bg-background px-4 py-3";
type Mode = "signin" | "register" | "recover";

export function VerificationForm({ enabled, hasChallenge }: {
  enabled: boolean; hasChallenge: boolean;
}) {
  const [sending, send, pendingSend] = useActionState(sendStudentOtp, initial);
  const [signedIn, signIn, pendingSignIn] = useActionState(signInStudentPassword, initial);
  const [verification, verify, pendingVerify] = useActionState(verifyStudentOtp, initial);
  const [mode, setMode] = useState<Mode>("signin");
  const [id, setId] = useState("");
  const [email, setEmail] = useState("");
  // Passwords live in component memory for the verification step, never localStorage.
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    if (!sending.retryAt) return;
    const tick = () => setRemaining(Math.max(0, Math.ceil((sending.retryAt! - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [sending.retryAt]);
  const switchMode = (next: Mode) => {
    setMode(next);
    if (next !== "register") { setPassword(""); setConfirm(""); setEmail(""); }
  };
  const otpMode = mode === "register" || mode === "recover";
  const canSubmit = enabled && !pendingSend && !pendingVerify && remaining <= 0;
  return <div className="space-y-5">
    {!enabled && <p role="status" className="rounded-xl border border-line p-4 text-muted">
      Student registration is temporarily unavailable. Contact the team for support.
    </p>}
    <div role="group" aria-label="Account options"
      className="grid grid-cols-2 gap-2 rounded-xl border border-line p-1 text-sm font-semibold">
      {([["signin", "Sign in"], ["register", "Register"]] as const).map(([value, label]) =>
        <button key={value} type="button" aria-pressed={mode === value}
          onClick={() => switchMode(value)}
          className={`min-h-11 rounded-lg px-3 py-2 ${mode === value ? "bg-accent-fill text-white" : "text-muted hover:text-foreground"}`}>
          {label}
        </button>
      )}
    </div>
    {mode === "signin" && <form action={signIn} className="space-y-4">
      <label className="block font-medium">Student ID
        <input name="student_id" maxLength={32} autoComplete="username" autoCapitalize="characters" required className={input} />
      </label>
      <label className="block font-medium">Password
        <input name="password" type="password" required autoComplete="current-password" className={input} />
      </label>
      <button disabled={!enabled || pendingSignIn}
        className="min-h-12 w-full rounded-xl bg-accent-fill px-6 py-3 font-semibold text-white disabled:opacity-50">
        {pendingSignIn ? "Signing in…" : "Sign in"}
      </button>
      <p role="alert" className="text-sm text-muted">{signedIn.error}</p>
      <div className="flex flex-wrap justify-between gap-3 text-sm">
        <button type="button" className="font-semibold text-accent underline"
          onClick={() => switchMode("recover")}>Forgot password / First-time setup?</button>
        <a href="/recover" className="text-accent underline">Email inaccessible?</a>
        <a href="/council-login" className="text-accent underline">Council administrator</a>
      </div>
    </form>}
    {otpMode && <>
      <p className="text-sm text-muted">
        {mode === "register"
          ? "Register once with your SMIU Student ID, email and a secure password. Your email will be verified before activation."
          : "Enter your existing Student ID. We will send a code only to your linked email so you can securely create or reset your password."}
      </p>
      <form action={send} className="space-y-4">
        <label className="block font-medium">Student ID
          <input name="student_id" value={id} onChange={e => setId(e.target.value)}
            required maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9-]{0,31}"
            autoCapitalize="characters" autoComplete="username" className={input} />
        </label>
        {mode === "register" && <>
          <label className="block font-medium">Email address
            <input name="email" type="email" required autoComplete="email" maxLength={254}
              value={email} onChange={e => setEmail(e.target.value)} className={input} />
          </label>
          <label className="block font-medium">Create password
            <input type="password" required minLength={12} maxLength={128} autoComplete="new-password"
              value={password} onChange={e => setPassword(e.target.value)} className={input} />
          </label>
          <label className="block font-medium">Confirm password
            <input type="password" required minLength={12} maxLength={128} autoComplete="new-password"
              value={confirm} onChange={e => setConfirm(e.target.value)} className={input} />
          </label>
          <p className="text-xs text-muted">Use 12–128 characters and a unique password. Email verification does not replace Student Card verification.</p>
          {password && confirm && password !== confirm &&
            <p role="alert" className="text-sm text-red-500">Passwords do not match.</p>}
        </>}
        <button disabled={!canSubmit || (mode === "register" && (password.length < 12 || password !== confirm))}
          className="min-h-12 w-full rounded-xl bg-accent-fill px-6 py-3 font-semibold text-white disabled:opacity-50">
          {pendingSend ? "Sending code…" : remaining > 0 ? `Resend in ${remaining}s` :
            sending.sent || hasChallenge ? "Resend verification code" : "Send verification code"}
        </button>
        <p role="status" aria-live="polite" className="text-sm text-muted">{sending.error || sending.message}</p>
      </form>
      {(sending.sent || hasChallenge) && <form action={verify} className="space-y-4 border-t border-line pt-5">
        <h2 className="font-semibold">Verify email and finish {mode === "register" ? "registration" : "password reset"}</h2>
        <label className="block font-medium">Six-digit email code
          <input name="code" required inputMode="numeric" autoComplete="one-time-code"
            pattern="[0-9]{6}" minLength={6} maxLength={6} className={input} />
        </label>
        {mode === "register" ? <>
          <input type="hidden" name="new_password" value={password} />
          <input type="hidden" name="confirm_password" value={confirm} />
        </> : <>
          <label className="block font-medium">New password
            <input name="new_password" required type="password" minLength={12} maxLength={128}
              autoComplete="new-password" className={input} />
          </label>
          <label className="block font-medium">Confirm new password
            <input name="confirm_password" required type="password" minLength={12} maxLength={128}
              autoComplete="new-password" className={input} />
          </label>
        </>}
        <button disabled={pendingVerify || pendingSend ||
          (mode === "register" && (password.length < 12 || password !== confirm))}
          className="min-h-12 w-full rounded-xl bg-accent-fill px-6 py-3 font-semibold text-white disabled:opacity-50">
          {pendingVerify ? "Verifying…" : mode === "register" ? "Verify & create account" : "Verify & reset password"}
        </button>
        <p role="alert" aria-live="polite" className="text-sm text-muted">{verification.error}</p>
        <p className="text-xs text-muted">The code expires in 5 minutes. Check Spam/Junk if you cannot find it.</p>
      </form>}
      <button type="button" className="text-sm font-semibold text-accent underline"
        onClick={() => switchMode("signin")}>Back to sign in</button>
    </>}
  </div>;
}
