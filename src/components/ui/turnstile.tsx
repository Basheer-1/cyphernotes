"use client";
import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";
type TurnstileApi = {
  render(el: HTMLElement, options: Record<string, unknown>): string;
  remove(id: string): void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}
export function Turnstile({
  siteKey,
  resetKey,
  onVerified,
}: {
  siteKey: string;
  resetKey: object;
  onVerified: (verified: boolean) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false),
    [token, setToken] = useState(""),
    [error, setError] = useState<string | null>(null);
  const load = useCallback(() => setReady(true), []);
  useEffect(() => {
    if (!ready || !container.current || !window.turnstile) return;
    const api = window.turnstile;
    let id: string | undefined;
    const render = () => {
      if (id) api.remove(id);
      setToken("");
      onVerified(false);
      id = api.render(container.current!, {
        sitekey: siteKey,
        action: "contact",
        size: container.current!.clientWidth < 300 ? "compact" : "normal",
        theme: document.documentElement.classList.contains("light")
          ? "light"
          : "dark",
        "response-field": false,
        callback: (value: string) => {
          setToken(value);
          onVerified(Boolean(value));
          setError(null);
        },
        "refresh-expired": "auto",
        "expired-callback": () => { setToken(""); onVerified(false); },
        "timeout-callback": () => { setToken(""); onVerified(false); },
        "error-callback": (code: string) => {
          setToken("");
          onVerified(false);
          // Turnstile error codes are safe diagnostics, not challenge tokens.
          setError(String(code || "unknown"));
          return true;
        },
      });
    };
    render();
    const observer = new MutationObserver(render);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => {
      observer.disconnect();
      if (id) api.remove(id);
    };
  }, [ready, siteKey, resetKey, onVerified]);
  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={load}
        onError={() => setError("script-load") }
      />
      <div
        ref={container}
        aria-label="Spam verification"
        className="min-h-16"
      />
      <input type="hidden" name="turnstile_token" value={token} />
      {error && (
        <p role="alert" className="text-sm text-muted">
          {error === "110200"
            ? "Verification is not authorized for this website domain. Please contact the site team."
            : "Verification could not load. Refresh the page or try another browser."}
          {" "}Error code: {error}.
        </p>
      )}
    </>
  );
}
