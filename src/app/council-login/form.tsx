"use client";
import { useActionState } from "react";
import { councilAdminLogin, type AdminLoginState } from "./actions";
const initial: AdminLoginState = {};
const input="mt-2 min-h-12 w-full rounded-xl border border-line bg-background px-4 py-3";
export function CouncilAdminLoginForm() {
  const [state, action, pending] = useActionState(councilAdminLogin,initial);
  return <form action={action} className="space-y-4">
    <label className="block text-sm font-medium">Admin ID
      <input name="admin_id" required autoCapitalize="characters" autoComplete="username"
        placeholder="COUNCIL-ADMIN-01" maxLength={16} className={input} />
    </label>
    <label className="block text-sm font-medium">Password
      <input name="password" required type="password" autoComplete="current-password" className={input} />
    </label>
    <button disabled={pending} className="min-h-12 w-full rounded-xl bg-accent-fill px-5 py-3 font-semibold text-white disabled:opacity-50">
      {pending?"Signing in…":"Sign in as administrator"}
    </button>
    <p role="alert" className="text-sm text-muted">{state.error}</p>
  </form>;
}
