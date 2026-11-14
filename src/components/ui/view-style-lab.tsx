"use client";

import { useEffect, useRef, useState } from "react";

const styles = [
  { id: "editorial", name: "Editorial", detail: "Spacious, balanced reading-room layout", icon: "▤" },
  { id: "dashboard", name: "Dashboard", detail: "Quick access, side-by-side sections", icon: "▦" },
  { id: "compact", name: "Compact List", detail: "Denser note rows and less scrolling", icon: "☷" },
  { id: "focus", name: "Reading Focus", detail: "Narrow readable column and fewer distractions", icon: "▥" },
] as const;
type StyleId = (typeof styles)[number]["id"];
function valid(value: string | undefined): value is StyleId {
  return styles.some((item) => item.id === value);
}

/** Staging-only presentation preferences; no data changes or server calls. */
export function ViewStyleLab() {
  const [selected, setSelected] = useState<StyleId>("editorial");
  const [open, setOpen] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const current = document.documentElement.dataset.viewStyle;
    setSelected(valid(current) ? current : "editorial");
  }, []);

  useEffect(() => {
    if (!open) return;
    const pointer = (event: PointerEvent) => {
      if (!host.current?.contains(event.target as Node)) setOpen(false);
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        toggle.current?.focus();
      }
    };
    document.addEventListener("pointerdown", pointer);
    document.addEventListener("keydown", keyboard);
    return () => {
      document.removeEventListener("pointerdown", pointer);
      document.removeEventListener("keydown", keyboard);
    };
  }, [open]);

  function choose(id: StyleId) {
    setSelected(id);
    document.documentElement.dataset.viewStyle = id;
    try { localStorage.setItem("smiunotes-staging-view-style", id); } catch {}
  }

  return (
    <div ref={host} className="relative shrink-0">
      <button
        ref={toggle}
        type="button"
        aria-label="View Style: choose website layout"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls="staging-view-style-options"
        onClick={() => setOpen((old) => !old)}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line bg-surface-solid px-2.5 text-xs font-semibold text-foreground hover:border-accent hover:text-accent sm:gap-2 sm:px-3 sm:text-sm"
      >
        <span aria-hidden="true">▦</span>
        <span>View Style</span>
        <svg aria-hidden="true" viewBox="0 0 20 20" className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2">
          <path d="m5 7 5 5 5-5" />
        </svg>
      </button>
      {open && (
        <div
          id="staging-view-style-options"
          className="absolute right-0 top-full z-[80] mt-2 max-h-[min(75dvh,510px)] w-[min(315px,calc(100vw-1.5rem))] overflow-y-auto rounded-xl border border-line bg-surface-solid p-3 text-foreground shadow-xl"
        >
          <p className="px-2 text-sm font-bold">Choose how you browse</p>
          <p className="px-2 pb-3 pt-1 text-xs leading-5 text-muted">Switch page layouts instantly. Your view stays saved in this browser.</p>
          <div className="space-y-1" aria-label="Website layouts">
            {styles.map((style) => (
              <button
                key={style.id}
                type="button"
                aria-pressed={selected === style.id}
                onClick={() => choose(style.id)}
                className={`flex w-full items-center gap-3 rounded-lg border px-3 py-3 text-left transition-colors hover:bg-surface ${selected === style.id ? "border-accent bg-surface" : "border-transparent"}`}
              >
                <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-background text-xl">{style.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{style.name}</span>
                  <span className="mt-0.5 block text-xs text-muted">{style.detail}</span>
                </span>
                <span aria-hidden="true" className="w-4 shrink-0 text-accent">{selected === style.id ? "✓" : ""}</span>
              </button>
            ))}
          </div>
          <p className="mt-3 border-t border-line px-2 pt-3 text-xs text-muted">Layout and color themes are independent. No website data is changed.</p>
        </div>
      )}
    </div>
  );
}
