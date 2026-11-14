"use client";

import { useEffect, useRef, useState } from "react";

const themes = [
  {
    id: "journal",
    name: "Campus Journal",
    hint: "Forest green · warm paper",
    swatches: ["#f7f5ef", "#245d50", "#b78545"],
  },
  {
    id: "archive",
    name: "Archive Blue",
    hint: "Navy · cool ivory",
    swatches: ["#f5f7f7", "#264d66", "#a77c4d"],
  },
  {
    id: "clay",
    name: "Clay & Cream",
    hint: "Terracotta · soft linen",
    swatches: ["#fbf5ee", "#945744", "#c0a27b"],
  },
  {
    id: "graphite",
    name: "Modern Graphite",
    hint: "Charcoal · understated teal",
    swatches: ["#f3f4f3", "#343b3b", "#397a77"],
  },
  {
    id: "maroon",
    name: "Maroon & Ivory",
    hint: "Deep burgundy · cream · brass",
    swatches: ["#f9f4ef", "#722f42", "#bc9864"],
  },
  {
    id: "mustard",
    name: "Golden Mustard",
    hint: "Soft yellow · warm cream · amber",
    swatches: ["#fff9e8", "#836014", "#d4a63a"],
  },
  {
    id: "brown",
    name: "Coffee Brown",
    hint: "Espresso · oat milk · copper",
    swatches: ["#f8f2e9", "#704935", "#b48560"],
  },
  {
    id: "sky",
    name: "Clear Sky",
    hint: "Sky blue · clean white · slate",
    swatches: ["#f0f9fd", "#126b92", "#83cce9"],
  },
  {
    id: "purple",
    name: "Original Purple",
    hint: "Current live palette · reference",
    swatches: ["#f4f5f7", "#5b4bdb", "#8b7cff"],
  },
] as const;

type ThemeId = (typeof themes)[number]["id"];

function isThemeId(value: string | null): value is ThemeId {
  return themes.some((theme) => theme.id === value);
}

/** Available only on staging. Never submits theme preferences to the server. */
export function ThemeLab() {
  const [selected, setSelected] = useState<ThemeId>("journal");
  const [isLight, setIsLight] = useState(true);
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    const theme = root.dataset.studyTheme ?? null;
    setSelected(isThemeId(theme) ? theme : "journal");
    setIsLight(root.classList.contains("light"));
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pick = (theme: ThemeId) => {
    setSelected(theme);
    document.documentElement.dataset.studyTheme = theme;
    try { localStorage.setItem("smiunotes-staging-palette", theme); } catch {}
  };

  const pickMode = (light: boolean) => {
    setIsLight(light);
    document.documentElement.classList.toggle("light", light);
    try { localStorage.setItem("cypher-theme", light ? "light" : "dark"); } catch {}
  };

  return (
    <div ref={menu} className="relative shrink-0">
      <button
        ref={trigger}
        type="button"
        aria-label="Theme Lab: compare staging design themes"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls="staging-theme-options"
        onClick={() => setOpen((previous) => !previous)}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-surface-solid px-3 text-xs font-semibold text-foreground transition-colors hover:border-accent hover:text-accent sm:text-sm"
      >
        <span aria-hidden="true">◐</span>
        <span>Theme Lab</span>
        <svg aria-hidden="true" viewBox="0 0 20 20" className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2">
          <path d="m5 7 5 5 5-5" />
        </svg>
      </button>
      {open && (
        <div
          id="staging-theme-options"
          className="absolute right-0 top-full z-[80] mt-2 max-h-[min(75dvh,570px)] w-[min(310px,calc(100vw-1.5rem))] overflow-y-auto rounded-xl border border-line bg-surface-solid p-3 text-foreground shadow-xl"
        >
          <p className="px-2 pb-1 text-sm font-bold">Staging theme comparison</p>
          <p className="px-2 pb-3 text-xs leading-5 text-muted">Switch instantly. Your choice stays in this browser. No change to the live website.</p>
          <div className="space-y-1" aria-label="Color palettes">
            {themes.map((theme) => (
              <button
                key={theme.id}
                type="button"
                aria-pressed={selected === theme.id}
                onClick={() => pick(theme.id)}
                className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-3 text-left transition-colors hover:bg-surface ${selected === theme.id ? "border-accent bg-surface" : "border-transparent"}`}
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{theme.name}</span>
                  <span className="mt-0.5 block text-xs text-muted">{theme.hint}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  {theme.swatches.map((swatch) => (
                    <span key={swatch} className="h-4 w-4 rounded-full border border-black/15" style={{ backgroundColor: swatch }} />
                  ))}
                  <span aria-hidden="true" className="w-4 text-center text-accent">{selected === theme.id ? "✓" : ""}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="mt-3 border-t border-line px-2 pt-3">
            <p className="mb-2 text-xs font-semibold text-muted">Appearance</p>
            <div className="flex gap-2">
              {([true, false] as const).map((light) => (
                <button
                  key={String(light)}
                  type="button"
                  aria-pressed={isLight === light}
                  onClick={() => pickMode(light)}
                  className={`min-h-10 flex-1 rounded-md border px-3 text-xs font-semibold ${isLight === light ? "border-accent text-accent" : "border-line text-muted"}`}
                >
                  {light ? "☀ Light" : "☾ Dark"}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
