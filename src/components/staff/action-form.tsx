"use client";
import { useActionState, type ReactNode } from "react";
export type ActionState = { error?: string; success?: string };
export function ActionForm({
  action,
  children,
  label,
  confirm,
}: {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  children?: ReactNode;
  label: string;
  confirm?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (confirm && !window.confirm(confirm)) event.preventDefault();
      }}
      className="space-y-4"
    >
      <fieldset disabled={pending} className="space-y-4 disabled:opacity-60">
        {children}
        <button
          type="submit"
          className="min-h-11 rounded-xl border border-line bg-surface-solid px-5 py-3 font-medium text-foreground"
        >
          {pending ? "Working…" : label}
        </button>
      </fieldset>
      <div aria-live="polite" aria-atomic="true">
        {state.error && (
          <p role="alert" className="text-sm text-foreground">
            {state.error}
          </p>
        )}
        {state.success && (
          <p className="text-sm text-accent">{state.success}</p>
        )}
      </div>
    </form>
  );
}
