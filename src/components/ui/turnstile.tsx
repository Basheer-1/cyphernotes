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
}: {
  siteKey: string;
  resetKey: object;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false),
    [token, setToken] = useState(""),
    [error, setError] = useState(false);
  const load = useCallback(() => setReady(true), []);
  useEffect(() => {
    if (!ready || !container.current || !window.turnstile) return;
    const api = window.turnstile;
    let id: string | undefined;
    const render = () => {
      if (id) api.remove(id);
      setToken("");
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
          setError(false);
        },
        "expired-callback": () => setToken(""),
        "error-callback": () => {
          setToken("");
          setError(true);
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
  }, [ready, siteKey, resetKey]);
  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={load}
        onError={() => setError(true)}
      />
      <div
        ref={container}
        aria-label="Spam verification"
        className="min-h-16"
      />
      <input type="hidden" name="turnstile_token" value={token} />
      {error && (
        <p role="alert" className="text-sm">
          Verification could not load. Refresh the page and try again.
        </p>
      )}
    </>
  );
}
