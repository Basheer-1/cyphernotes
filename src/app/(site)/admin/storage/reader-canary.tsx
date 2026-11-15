"use client";

import { useState } from "react";
import { r2ReaderCanary } from "./actions";

type Candidate = { id: string; title: string; status: string };

export function R2ReaderCanary({ notes }: { notes: Candidate[] }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [passed, setPassed] = useState(false);

  async function run() {
    if (!window.confirm(
      "Read an existing published note and a private draft directly from R2 to check browser media access? No files or provider settings will change.",
    )) return;
    setBusy(true);
    setPassed(false);
    const candidates = [
      notes.find(note => note.status === "published"),
      notes.find(note => note.status === "draft"),
    ].filter((value): value is Candidate => Boolean(value));
    try {
      if (candidates.length !== 2) throw Error("A published note and a draft are both required for this check.");
      for (const note of candidates) {
        setMessage("Testing private R2 reader for " + note.title + "…");
        const ticket = await r2ReaderCanary(note.id);
        const [pdfResponse, pageResponse] = await Promise.all([
          fetch(ticket.pdfUrl, { cache: "no-store", referrerPolicy: "no-referrer" }),
          fetch(ticket.pageUrl, { cache: "no-store", referrerPolicy: "no-referrer" }),
        ]);
        if (!pdfResponse.ok || !pageResponse.ok)
          throw Error("R2 signed GET or CORS failed for " + note.title + ".");
        const [pdfBlob, pageBlob] = await Promise.all([pdfResponse.blob(), pageResponse.blob()]);
        const prefix = new TextDecoder("ascii").decode(new Uint8Array(await pdfBlob.slice(0, 8).arrayBuffer()));
        if (!prefix.startsWith("%PDF-")) throw Error("R2 original PDF has an invalid header.");
        const bitmap = await createImageBitmap(pageBlob);
        try {
          if (bitmap.width !== ticket.width || bitmap.height !== ticket.height)
            throw Error("R2 WebP page dimensions did not match verified metadata.");
        } finally {
          bitmap.close();
        }
      }
      setPassed(true);
      setMessage("PASS: Real published and private-draft PDFs and WebP pages loaded through private R2 signed URLs with browser CORS and matching dimensions. Supabase remains primary.");
    } catch (error) {
      setMessage("NOT PASSED: " + (error instanceof Error ? error.message : "Unknown reader issue") +
        ". Do not switch provider.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="rounded-xl border border-line bg-surface p-5 space-y-3">
      <h2 className="font-heading text-xl font-semibold">R2 real-note reader canary</h2>
      <p className="text-sm leading-6 text-muted">
        Safely test real published and draft notes via R2 private signed PDF
        and WebP reads. Checks browser CORS and image dimensions, without
        modifying any note or switching production storage.
      </p>
      <button type="button" onClick={run} disabled={busy}
        className="min-h-11 rounded-xl border border-line bg-surface-solid px-5 py-3 font-semibold disabled:opacity-50">
        {busy ? "Checking R2 reader…" : "Test R2 reader for published and draft notes"}
      </button>
      {message && <p role="status" aria-live="polite"
        className={passed ? "text-sm text-accent" : "text-sm text-muted"}>{message}</p>}
    </div>
  );
}
