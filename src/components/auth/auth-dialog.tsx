"use client";

import { useEffect, useRef, useState } from "react";
import { VerificationForm } from "@/app/verify/verification-form";

/** A guest action opens the existing Student ID + password registration and recovery form in a modal. */
export function AuthDialog({
  label,
  enabled,
  autoOpen = false,
  description,
  className = "min-h-11 rounded-xl bg-accent-fill px-5 py-3 font-medium text-white",
}: {
  label: string;
  enabled: boolean;
  autoOpen?: boolean;
  description?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(autoOpen);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) node.showModal();
    if (!open && node.open) node.close();
  }, [open]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {label}
      </button>
      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (event.target === dialog.current) setOpen(false);
        }}
        aria-label="Sign in to SMIU Notes"
        className="fixed inset-0 m-auto max-h-[90dvh] w-[min(34rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-line bg-surface-solid p-5 text-foreground shadow-2xl backdrop:bg-black/75 sm:p-8"
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-accent">SMIU Notes account</p>
            <h2 className="mt-1 text-2xl font-semibold">Sign in to continue</h2>
          </div>
          <button type="button" onClick={() => setOpen(false)}
            aria-label="Close sign in" className="min-h-11 min-w-11 rounded-xl border border-line text-xl">×</button>
        </div>
        <p className="mb-5 text-sm text-muted">{description ?? "Browse freely. Sign in only to save notes, track progress, contribute or join discussions."}</p>
        <VerificationForm enabled={enabled} hasChallenge={false} />
        <p className="mt-5 text-sm text-muted">Need help? <a className="text-accent underline" href="/contact">Contact the team</a>.</p>
      </dialog>
    </>
  );
}
