"use client";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { acknowledgeApproval } from "@/app/(site)/notifications/actions";

/**
 * Render directly under <body>. The Home page is wrapped in .page-enter,
 * which animates transform and would otherwise turn fixed positioning into
 * page-relative positioning on mobile browsers.
 */
export function VerificationWelcome({ notificationId }: { notificationId: string }) {
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  const [visible, setVisible] = useState(true);
  const [pending, startTransition] = useTransition();
  const continueRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!mounted || !visible) return;
    const oldOverflow = document.body.style.overflow;
    const oldPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0)
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    const focus = window.requestAnimationFrame(() => continueRef.current?.focus());
    return () => {
      window.cancelAnimationFrame(focus);
      document.body.style.overflow = oldOverflow;
      document.body.style.paddingRight = oldPaddingRight;
    };
  }, [mounted, visible]);

  const close = () => {
    setVisible(false);
    startTransition(() => { void acknowledgeApproval(notificationId); });
  };

  if (!mounted || !visible) return null;
  return createPortal(
    <div
      role="presentation"
      className="fixed inset-0 z-[1000] flex items-center justify-center overflow-y-auto bg-black/75 px-4 py-6"
      style={{ minHeight: "100dvh", paddingTop: "max(1.5rem, env(safe-area-inset-top))", paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="verified-welcome-title"
        aria-describedby="verified-welcome-description"
        className="glass-panel my-auto w-full max-w-md space-y-5 p-6 shadow-2xl sm:p-8"
      >
        <h2 id="verified-welcome-title" className="text-2xl font-bold">
          Student ID verified!
        </h2>
        <p id="verified-welcome-description" className="leading-relaxed text-muted">
          Your identity has been approved. Welcome to CypherNotes! You can now join community discussions and apply to become a contributor.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            ref={continueRef}
            href="/browse"
            onClick={close}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent-fill px-5 py-3 font-semibold text-white"
          >
            Continue to notes
          </Link>
          <button
            type="button"
            disabled={pending}
            className="min-h-11 rounded-xl px-4 text-sm font-medium text-accent"
            onClick={close}
          >
            Dismiss
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
