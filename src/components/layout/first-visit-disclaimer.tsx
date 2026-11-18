"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";

const storageKey = "cyphernotes:disclaimer:v1";
function snapshot() {
  try { return window.localStorage.getItem(storageKey) !== "accepted"; }
  catch { return true; }
}
const subscribe = () => () => {};
export function FirstVisitDisclaimer() {
  const firstVisit = useSyncExternalStore(subscribe, snapshot, () => false);
  const [dismissed, setDismissed] = useState(false);
  const showing = firstVisit && !dismissed;
  useEffect(() => {
    if (!showing) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [showing]);
  if (!showing) return null;
  function accept() {
    try { window.localStorage.setItem(storageKey, "accepted"); } catch { /* private browsing */ }
    setDismissed(true);
    window.dispatchEvent(new Event("smiunotes:disclaimer-accepted"));
  }
  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center overflow-y-auto bg-black/75 px-4 py-6"
      style={{minHeight:"100dvh",paddingTop:"max(1.5rem, env(safe-area-inset-top))",paddingBottom:"max(1.5rem, env(safe-area-inset-bottom))"}}>
      <section role="dialog" aria-modal="true" aria-labelledby="cn-disclaimer-heading"
        aria-describedby="cn-disclaimer-description"
        className="glass-panel my-auto w-full max-w-lg space-y-4 p-6 shadow-2xl sm:p-8">
        <p className="text-sm font-semibold text-accent">Before you begin</p>
        <h2 id="cn-disclaimer-heading" className="text-2xl font-bold">Independent student notes platform</h2>
        <div id="cn-disclaimer-description" className="space-y-3 text-sm leading-relaxed text-muted">
          <p><strong className="text-foreground">SMIU Notes is an independent, unofficial student project.</strong> We are not affiliated with, sponsored by, endorsed by or operated by Sindh Madressatul Islam University (SMIU).</p>
          <p>Notes are voluntarily contributed for educational preparation. Only original or authorized learning materials are permitted; confidential, restricted or unreleased assessment content is prohibited. We do not guarantee exam questions, accuracy, grades or university approval.</p>
          <p>Students should verify important material against their lecturer’s instructions and official university sources. Never upload restricted exam materials or another person’s private information.</p>
        </div>
        <Link href="/privacy" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent underline">Privacy & data practices</Link>
        <button type="button" onClick={accept} autoFocus
          className="block min-h-12 w-full rounded-xl bg-accent-fill px-5 py-3 font-semibold text-white">
          I understand — continue to SMIU Notes
        </button>
        <p className="text-xs text-muted">Shown once per browser storage profile. If browser storage is cleared, it may appear again.</p>
      </section>
    </div>
  );
}
