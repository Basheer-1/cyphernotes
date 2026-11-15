"use client";

import { useState } from "react";
import { auditR2Note } from "./actions";

type Note = { id: string; title: string };

export function FinalR2Audit({ notes }: { notes: Note[] }) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [verified, setVerified] = useState(0);
  const [message, setMessage] = useState("");
  const [passed, setPassed] = useState(false);

  async function run() {
    if (!window.confirm(
      "Re-read and SHA-256 compare every existing PDF and WebP page in Supabase and R2? This is read-only and does not switch your storage provider.",
    )) return;
    setBusy(true);
    setProgress(0);
    setVerified(0);
    setPassed(false);
    let total = 0;
    let failed = "";
    try {
      for (let i = 0; i < notes.length; i++) {
        setMessage("Verifying " + notes[i].title + "…");
        const result = await auditR2Note(notes[i].id);
        if (!result.ok) {
          failed = notes[i].title + ": " + result.error;
          break;
        }
        total += result.verifiedObjects;
        setVerified(total);
        setProgress(i + 1);
      }
      const complete = !failed && notes.length === 7 && total === 138;
      setPassed(complete);
      setMessage(failed
        ? "FAILED: " + failed + ". Do not switch storage provider."
        : complete
          ? "PASS: All 7 notes and all 138 objects independently SHA-256 verified in R2. Supabase originals and active provider remain unchanged."
          : "CHECK REQUIRED: " + progress + " notes checked; " + total +
            " objects verified. Expected 7 notes / 138 objects. Do not cut over.");
    } catch (error) {
      setMessage("Verification stopped: " +
        (error instanceof Error ? error.message : "Unexpected error") +
        ". Do not switch provider.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-line bg-surface p-5 space-y-3">
      <h2 className="font-heading text-xl font-semibold">Final R2 integrity audit</h2>
      <p className="text-sm leading-6 text-muted">
        Independently re-reads each source PDF and WebP image and its R2
        counterpart, compares metadata and SHA-256, and checks that notes did
        not change during verification. Nothing is copied, removed, or switched.
      </p>
      <button
        type="button"
        disabled={busy || notes.length !== 7}
        onClick={run}
        className="min-h-11 rounded-xl border border-line bg-surface-solid px-5 py-3 font-semibold disabled:opacity-50"
      >
        {busy ? "Verifying…" : "Verify all R2 copies (read-only)"}
      </button>
      {busy && <p className="text-sm text-muted" role="status">
        Checked {progress} / {notes.length} notes; {verified} objects
      </p>}
      {message && <p className={passed ? "text-sm text-accent" : "text-sm text-muted"} role="status" aria-live="polite">
        {message}
      </p>}
    </div>
  );
}
