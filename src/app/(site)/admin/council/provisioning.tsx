"use client";
import { useActionState } from "react";
import { provisionCouncilAdmin, type ProvisionState } from "./actions";

function OneCouncilAccount({loginId}:{loginId:"COUNCIL-ADMIN-01"|"COUNCIL-ADMIN-02"}) {
  const [state,action,pending]=useActionState(provisionCouncilAdmin,{} as ProvisionState);
  return <form action={action} className="rounded-xl border border-line p-4">
    <input type="hidden" name="login_id" value={loginId} />
    <h3 className="font-semibold">{loginId}</h3>
    <p className="mt-1 text-xs text-muted">Creates this institutional administrator once. Credentials are shown only after successful creation.</p>
    <button type="submit" disabled={pending || Boolean(state.login_id)}
      className="mt-3 min-h-11 rounded-lg border border-accent/40 px-4 font-semibold text-accent disabled:opacity-50">
      {pending?"Creating…":"Create account & generate password"}
    </button>
    {state.password && <div className="mt-3 space-y-2 rounded-lg bg-surface p-3">
      <p className="text-sm font-semibold">Created — save credentials securely now</p>
      <p className="break-all font-mono text-sm">ID: {state.login_id}</p>
      <p className="break-all font-mono text-sm">Password: {state.password}</p>
      <p className="text-xs text-muted">Password cannot be displayed again after you leave or reload this page.</p>
    </div>}
    {state.error && <p role="alert" className="mt-2 text-sm text-muted">{state.error}</p>}
  </form>;
}
export function CouncilAccountProvisioning() {
  return <section className="mt-8 space-y-3 rounded-xl border border-line p-5">
    <h2 className="text-xl font-semibold">Council administrator accounts</h2>
    <p className="text-sm text-muted">Only for approved university officers. These are real full-admin accounts. You retain responsibility for distributing and securing their credentials.</p>
    <OneCouncilAccount loginId="COUNCIL-ADMIN-01"/>
    <OneCouncilAccount loginId="COUNCIL-ADMIN-02"/>
  </section>;
}
