"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { registerPushOnDevice } from "@/app/(site)/notifications/actions";

const disclaimerKey = "cyphernotes:disclaimer:v1";
const promptKey = "smiunotes:push-prompt:v1";

function keyBytes(key: string): ArrayBuffer {
  const base64 = key.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

export function FirstVisitPushPrompt({ publicKey }: { publicKey: string | null }) {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    async function evaluate() {
      if (!publicKey || !window.isSecureContext || !("Notification" in window) ||
          !("serviceWorker" in navigator) || !("PushManager" in window) ||
          Notification.permission === "denied") return;
      try {
        // Never compete with the disclaimer, repeat a declined invitation,
        // or prompt a device that already has a push subscription.
        if (localStorage.getItem(disclaimerKey) !== "accepted" ||
            localStorage.getItem(promptKey) === "handled") return;
        const registration = await navigator.serviceWorker.getRegistration("/push-sw.js");
        const existing = await registration?.pushManager.getSubscription();
        if (existing) return;
        if (alive) setShow(true);
      } catch {
        // Storage may be unavailable in private browsing. Do not nag.
      }
    }
    function afterDisclaimer() { void evaluate(); }
    window.addEventListener("smiunotes:disclaimer-accepted", afterDisclaimer);
    void evaluate();
    return () => { alive = false; window.removeEventListener("smiunotes:disclaimer-accepted", afterDisclaimer); };
  }, [publicKey]);

  useEffect(() => {
    if (!show) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [show]);

  function dismiss() {
    try { localStorage.setItem(promptKey, "handled"); } catch { /* storage unavailable */ }
    setShow(false);
  }

  async function enable() {
    if (!publicKey || busy) return;
    setBusy(true);
    setError("");
    try {
      // Browser permission must follow the visitor's explicit click.
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        dismiss();
        return;
      }
      const registration = await navigator.serviceWorker.register("/push-sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      const created = !subscription;
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes(publicKey),
        });
      }
      const result = subscription.toJSON();
      if (!result.endpoint || !result.keys?.p256dh || !result.keys.auth)
        throw new Error("Browser did not return valid subscription details.");
      const saved = await registerPushOnDevice({
        endpoint: result.endpoint,
        keys: { p256dh: result.keys.p256dh, auth: result.keys.auth },
      });
      if (!saved.ok) {
        if (created) await subscription.unsubscribe();
        throw new Error(saved.error || "Could not activate push notifications.");
      }
      dismiss();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not enable notifications. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!show) return null;
  return (
    <div className="fixed inset-0 z-[1090] flex items-center justify-center overflow-y-auto bg-black/75 px-4 py-6"
      style={{ minHeight: "100dvh", paddingTop: "max(1.5rem, env(safe-area-inset-top))", paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}>
      <section role="dialog" aria-modal="true" aria-labelledby="push-invite-title"
        aria-describedby="push-invite-description"
        className="glass-panel my-auto w-full max-w-md space-y-4 p-6 shadow-2xl sm:p-8">
        <p className="text-sm font-semibold text-accent">Stay informed</p>
        <h2 id="push-invite-title" className="text-2xl font-bold">Enable notifications?</h2>
        <p id="push-invite-description" className="text-sm leading-6 text-muted">
          Get SMIU updates, verification results, contributor decisions and important account alerts on this device,
          even when the website is closed. We will not send alerts for every newly published note.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <button type="button" disabled={busy} onClick={() => void enable()}
            className="min-h-12 flex-1 rounded-xl bg-accent-fill px-5 py-3 font-semibold text-white disabled:opacity-50">
            {busy ? "Enabling…" : "Enable notifications"}
          </button>
          <button type="button" disabled={busy} onClick={dismiss}
            className="min-h-12 rounded-xl border border-line px-5 py-3 font-semibold disabled:opacity-50">
            Not now
          </button>
        </div>
        {error && <p role="alert" className="text-sm text-muted">{error}</p>}
        <p className="text-xs leading-5 text-muted">
          You can change this anytime in <Link href="/profile" onClick={dismiss} className="font-semibold text-accent underline">Profile settings</Link>.
          Your browser will ask for permission only if you select Enable.
        </p>
      </section>
    </div>
  );
}
