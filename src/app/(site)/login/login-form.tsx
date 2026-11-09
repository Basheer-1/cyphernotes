"use client";

import { useActionState } from "react";
import { login } from "./actions";

export function LoginForm({ configured }: { configured: boolean }) {
  const [state, action, pending] = useActionState(login, { error: null });
  const inputClass =
    "mt-2 min-h-11 w-full rounded-xl border border-line bg-background px-4 py-3 text-foreground";
  return (
    <form action={action} className="mt-8 space-y-5">
      <div>
        <label htmlFor="email" className="text-sm font-medium">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          maxLength={254}
          required
          className={inputClass}
          disabled={pending || !configured}
        />
      </div>
      <div>
        <label htmlFor="password" className="text-sm font-medium">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          maxLength={1024}
          required
          className={inputClass}
          disabled={pending || !configured}
        />
      </div>
      <div aria-live="polite" aria-atomic="true">
        {state.error && (
          <p role="alert" className="text-sm text-foreground">
            {state.error}
          </p>
        )}
        {!configured && (
          <p className="text-sm text-muted">
            Staff sign-in is not configured yet. Please contact the
            administrator.
          </p>
        )}
      </div>
      <button
        type="submit"
        disabled={pending || !configured}
        className="min-h-11 w-full rounded-xl bg-accent-fill px-6 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
      <p className="text-sm leading-relaxed text-muted">
        Need access or a password reset? Contact your CypherNotes administrator.
      </p>
    </form>
  );
}
