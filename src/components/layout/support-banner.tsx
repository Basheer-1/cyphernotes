"use client";
import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const key = "cyphernotes:support-banner:hidden:session";
const subscribe = () => () => {};
function getVisible() {
  try { return window.sessionStorage.getItem(key) !== "yes"; } catch { return true; }
}
export function SupportBanner() {
  const pathname = usePathname();
  const visible = useSyncExternalStore(subscribe,getVisible,()=>false);
  const [dismissed,setDismissed] = useState(false);
  if (!visible || dismissed || pathname==="/support" || pathname.startsWith("/admin") ||
      pathname.startsWith("/staff")) return null;
  return <aside aria-label="Support CypherNotes" className="border-b border-line bg-surface-solid px-4 py-2.5">
    <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-2 text-center text-sm sm:justify-between sm:text-left">
      <p className="min-w-0 text-foreground">
        <span aria-hidden="true">💜</span>{" "}
        <strong>Help keep student notes free.</strong>{" "}
        <span className="text-muted">Voluntary support helps maintain CypherNotes.</span>
      </p>
      <div className="flex items-center gap-3">
        <Link href="/support" className="inline-flex min-h-10 items-center rounded-xl border border-accent/40 px-4 font-semibold text-accent hover:bg-accent/10">
          Support the project
        </Link>
        <button type="button" aria-label="Dismiss support banner"
          className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-line text-muted hover:text-foreground"
          onClick={()=>{try{sessionStorage.setItem(key,"yes");}catch{}setDismissed(true);}}>×</button>
      </div>
    </div>
  </aside>;
}
