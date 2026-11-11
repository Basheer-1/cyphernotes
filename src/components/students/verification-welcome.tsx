"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { acknowledgeApproval } from "@/app/(site)/notifications/actions";

export function VerificationWelcome({notificationId}:{notificationId:string}) {
  const [visible,setVisible] = useState(true);
  const [pending,startTransition] = useTransition();
  if (!visible) return null;
  return <div role="dialog" aria-modal="true" aria-labelledby="verified-welcome-title"
    className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-5">
    <section className="glass-panel w-full max-w-md space-y-5 p-7 shadow-2xl">
      <h2 id="verified-welcome-title" className="text-2xl font-bold">Student ID verified!</h2>
      <p className="leading-relaxed text-muted">
        Your identity has been approved. Welcome to CypherNotes! You can now join community discussions and apply to become a contributor.
      </p>
      <Link href="/browse" onClick={()=>{
        setVisible(false);
        startTransition(()=>{void acknowledgeApproval(notificationId);});
      }} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent-fill px-5 py-3 font-semibold text-white">
        Continue to notes
      </Link>
      <button type="button" disabled={pending} className="ml-4 min-h-11 px-2 text-sm text-accent"
        onClick={()=>{setVisible(false);startTransition(()=>{void acknowledgeApproval(notificationId);});}}>Dismiss</button>
    </section>
  </div>;
}
