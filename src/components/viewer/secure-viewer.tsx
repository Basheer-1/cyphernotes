"use client";
import { useEffect, useRef, useState } from "react";
import { NoteAttribution } from "@/components/content/note-attribution";
import type { Manifest } from "@/lib/media/access";

function LazyPage({
  id,
  page,
  preview,
}: {
  id: string;
  page: Manifest["pages"][number];
  preview: boolean;
}) {
  const wrapper = useRef<HTMLElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const signed = useRef<{ url: string; until: number } | null>(null);
  const [near, setNear] = useState(false),
    [retry, setRetry] = useState(0),
    [error, setError] = useState(false);
  useEffect(() => {
    const element = wrapper.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => setNear(entries[0].isIntersecting),
      { rootMargin: "800px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    if (!near) {
      target.width = 0;
      target.height = 0;
      return;
    }
    const abort = new AbortController();
    let live = true;
    async function load() {
      setError(false);
      try {
        // Refresh only on demand; no interval requests or pre-signing unseen pages.
        if (!signed.current || signed.current.until < Date.now() + 5000) {
          const response = await fetch(
            `/api/${preview ? "staff/" : ""}notes/${id}/pages/${page.page_number}`,
            { cache: "no-store", signal: abort.signal },
          );
          if (!response.ok) throw new Error("Page unavailable");
          const data = await response.json();
          signed.current = {
            url: data.url,
            until: Date.now() + data.expiresIn * 1000,
          };
        }
        const response = await fetch(signed.current!.url, {
          cache: "no-store",
          signal: abort.signal,
          referrerPolicy: "no-referrer",
        });
        if (!response.ok) {
          signed.current = null;
          throw new Error("Page URL expired");
        }
        const bitmap = await createImageBitmap(await response.blob());
        try {
          if (live && target) {
            target.width = bitmap.width;
            target.height = bitmap.height;
            target.getContext("2d")?.drawImage(bitmap, 0, 0);
          }
        } finally {
          bitmap.close();
        }
      } catch {
        if (live && !abort.signal.aborted) setError(true);
      }
    }
    void load();
    return () => {
      live = false;
      abort.abort();
      target.width = 0;
      target.height = 0;
    };
  }, [id, page.page_number, near, retry, preview]);
  return (
    <figure
      ref={wrapper}
      className="viewer-page relative my-6 overflow-hidden rounded-xl border border-line bg-surface-solid"
      style={{ aspectRatio: `${page.width}/${page.height}` }}
      aria-label={`Page ${page.page_number}`}
    >
      <canvas
        ref={canvas}
        role="img"
        aria-label={`Notes page ${page.page_number}`}
        className="block h-full w-full select-none"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
      >
        <span className="-rotate-30 text-3xl font-bold text-violet-500/15 sm:text-6xl">
          CypherNotes
        </span>
      </div>
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-surface-solid p-4 text-center">
          <p>Page unavailable or its link expired.</p>
          <button
            onClick={() => setRetry((n) => n + 1)}
            className="min-h-11 rounded-xl border border-line px-5 py-3"
          >
            Retry page {page.page_number}
          </button>
        </div>
      )}
    </figure>
  );
}
export function SecureViewer({
  id,
  manifest,
  preview = false,
}: {
  id: string;
  manifest: Manifest;
  preview?: boolean;
}) {
  useEffect(() => {
    function block(event: KeyboardEvent) {
      if (
        (event.ctrlKey || event.metaKey) &&
        ["p", "s", "c"].includes(event.key.toLowerCase())
      )
        event.preventDefault();
    }
    document.addEventListener("keydown", block);
    return () => document.removeEventListener("keydown", block);
  }, []);
  return (
    <section
      className="secure-viewer select-none"
      onContextMenu={(e) => e.preventDefault()}
      onCopy={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      aria-label="Protected notes viewer"
    >
      <header className="glass-panel mb-8 p-6">
        <p className="text-sm text-accent">
          {preview ? "Staff preview" : "CypherNotes"} · {manifest.pageCount}{" "}
          pages
        </p>
        <h1 className="mt-3 break-words font-heading text-2xl font-bold sm:text-3xl">
          {manifest.title}
        </h1>
        {manifest.description && (
          <p className="mt-4 whitespace-pre-wrap text-muted">
            {manifest.description}
          </p>
        )}
        <NoteAttribution lecturerNames={manifest.lecturer_names} contributorName={manifest.contributor_name} />
        <p className="mt-4 text-sm text-muted">
          Scroll to read. Pages load as you approach them.
        </p>
      </header>
      {manifest.pages.map((page) => (
        <LazyPage
          key={page.page_number}
          id={id}
          page={page}
          preview={preview}
        />
      ))}
    </section>
  );
}
