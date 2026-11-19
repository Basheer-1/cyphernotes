"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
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
  const [secondsLeft,setSecondsLeft] = useState(10);
  const isBannerPage = pathname==="/support" || pathname.startsWith("/admin") || pathname.startsWith("/staff");
  useEffect(() => {
    if (!visible || dismissed || isBannerPage || secondsLeft === 0) return;
    const interval = window.setInterval(() => {
      setSecondsLeft(current => Math.max(0, current - 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [visible, dismissed, isBannerPage, secondsLeft]);
  if (!visible || dismissed || isBannerPage) return null;
  return <aside aria-label="Support SMIU Notes" className="border-b border-line bg-surface-solid/95 px-4 py-2.5">
    <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-2 text-center text-sm sm:justify-between sm:text-left">
      <p className="min-w-0 text-foreground">
        <span aria-hidden="true">💜</span>{" "}
        <strong>Help keep student notes free.</strong>{" "}
        <span className="text-muted">Voluntary support helps maintain SMIU Notes.</span>
      </p>
      <div className="flex items-center gap-3">
        <Link href="/support" className="inline-flex min-h-10 items-center rounded-xl border border-accent/40 px-4 font-semibold text-accent hover:bg-accent/10">
          Support the project
        </Link>
        <button type="button"
          aria-label={secondsLeft > 0 ? `Close support banner available in ${secondsLeft} seconds` : "Dismiss support banner"}
          disabled={secondsLeft > 0}
          className="inline-flex min-h-10 min-w-12 items-center justify-center rounded-lg border border-line px-2 text-sm font-semibold text-muted transition-colors disabled:cursor-not-allowed disabled:opacity-60 enabled:hover:text-foreground"
          onClick={()=>{if(secondsLeft>0)return;try{sessionStorage.setItem(key,"yes");}catch{}setDismissed(true);}}>
          {secondsLeft>0 ? `${secondsLeft}s` : "×"}
        </button>
      </div>
    </div>
  </aside>;
}
