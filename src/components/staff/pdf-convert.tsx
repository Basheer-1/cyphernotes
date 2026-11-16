"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { uploadWithMediaTicket } from "@/lib/media/browser-upload";
import { convertPdf, type ConversionStats } from "@/lib/media/convert";
import { MAX_PDF_BYTES } from "@/lib/notes/validation";
import {
  originalForConversion,
  beginRender,
  pageUploadTicket,
  mediaOperation,
} from "@/app/(site)/staff/notes/media-actions";
export function PdfConvert({ id }: { id: string }) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const [stats, setStats] = useState<ConversionStats | null>(null);
  const [preview, setPreview] = useState<{ old: string; optimized: string } | null>(null);
  const [useOptimized, setUseOptimized] = useState(false);
  const [workingMode, setWorkingMode] = useState<"benchmark" | "convert" | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [failure, setFailure] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const router = useRouter();
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => () => {
    if (preview) { URL.revokeObjectURL(preview.old); URL.revokeObjectURL(preview.optimized); }
  }, [preview]);
  const mib = (bytes: number) => (bytes / 1048576).toFixed(2);
  const saving = stats && stats.legacyBytes > 0
    ? Math.max(0, (1 - stats.optimizedBytes / stats.legacyBytes) * 100).toFixed(1)
    : "0.0";
  async function convert(benchmark = false) {
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    setWorkingMode(benchmark ? "benchmark" : "convert");
    setMessage("Opening your PDF securely…");
    setProgress(null);
    setFailure(false);
    if (benchmark) { setStats(null); setUseOptimized(false); setPreview(null); }
    try {
      const original = await originalForConversion(id);
      if (!original.ok) throw new Error(original.error);
      const response = await fetch(original.url, {
        signal: abort.signal,
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Unable to read the original PDF.");
      const blob = await response.blob();
      if (blob.size > MAX_PDF_BYTES)
        throw new Error("Original PDF is too large.");
      let renderId = "";
      const outcome = await convertPdf(new Uint8Array(await blob.arrayBuffer()), {
        profile: benchmark ? "benchmark" : useOptimized ? "optimized" : "legacy",
        comparePage: (_, old, optimized) => {
          setPreview({ old: URL.createObjectURL(old), optimized: URL.createObjectURL(optimized) });
        },
        signal: abort.signal,
        progress: (text) => {
          setMessage(text);
          const match = text.match(/(?:Converting|Uploading|Compared) page (\\d+) of (\\d+)/);
          if (match) setProgress({done: Number(match[1]),total: Number(match[2])});
        },
        begin: async (count, sha) => {
          if (benchmark) return;
          const result = await beginRender(id, count, sha);
          if (!result.ok) throw new Error(result.error);
          renderId = result.renderId;
        },
        page: async (number, image) => {
          if (benchmark) return;
          const ticket = await pageUploadTicket(id, renderId, number, image.size);
          if (!ticket.ok) throw new Error(ticket.error);
          try {
            await uploadWithMediaTicket(ticket.ticket, image, "note-pages", abort.signal);
          } catch {
            throw new Error("Page upload failed. Reset conversion before retrying.");
          }
        },
      });
      if (benchmark) {
        setStats(outcome);
        setMessage("Comparison finished. Nothing uploaded or changed in storage.");
        return;
      }
      setMessage("Verifying and sealing converted pages…");
      const result = await mediaOperation(id, "finalize", renderId);
      if (result.error) throw new Error(result.error);
      setProgress({done:outcome.pages,total:outcome.pages});
      setMessage(`All ${outcome.pages} pages are ready. ${mib(outcome.selectedBytes)} MiB of watermarked WebP stored privately. Review the preview below before asking an admin to publish.`);
    } catch (error) {
      if (!benchmark) setFailure(true);
      setMessage(
        abort.signal.aborted
          ? "Conversion cancelled. Reset converted pages before retrying."
          : error instanceof Error
            ? error.message
            : "Conversion failed. Reset and retry.",
      );
    } finally {
      controller.current = null;
      setBusy(false);
      setWorkingMode(null);
      if (!benchmark) router.refresh();
    }
  }
  return (
    <div className="mt-5 space-y-4">
      <div className="rounded-2xl border border-accent/30 bg-accent/5 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">Next step · Required</p>
            <h3 className="mt-2 font-heading text-xl font-bold text-foreground">Prepare your PDF for viewing</h3>
          </div>
          <span className="rounded-full border border-line px-3 py-1 text-xs text-muted">Automatic page conversion</span>
        </div>
        <p className="mt-3 text-sm leading-6 text-muted">
          Your original PDF is already uploaded. Click the button below once.
          We’ll create protected, watermarked pages and securely upload them for readers.
          You don’t need to change any settings.
        </p>
        <ol className="mt-4 list-inside list-decimal space-y-1 text-xs leading-5 text-muted">
          <li>Prepare pages (this step)</li>
          <li>Review the converted pages</li>
          <li>Admin approves and publishes the note</li>
        </ol>
        <button
          type="button"
          onClick={() => void convert(false)}
          disabled={busy}
          className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-accent-fill px-6 py-3 text-base font-semibold text-white disabled:cursor-wait disabled:opacity-60 sm:w-auto"
        >
          {workingMode === "convert" ? "Preparing your pages…" : "Prepare pages for publishing →"}
        </button>
        {busy && workingMode==="convert" && (
          <p className="mt-3 text-xs text-muted">Keep this tab open until the pages are ready. You can continue editing your note afterwards.</p>
        )}
      </div>
      <details className="rounded-xl border border-line p-4">
        <summary className="cursor-pointer text-sm font-medium text-foreground">
          Advanced (optional): Compare WebP file sizes
        </summary>
        <p className="mt-3 text-sm leading-6 text-muted">
          Optional for experienced contributors. Compare image quality and storage size
          before choosing optimized pages. This comparison does not upload or modify anything.
          Skipping it is perfectly fine.
        </p>
        <button
          type="button"
          onClick={() => void convert(true)}
          disabled={busy}
          className="mt-3 min-h-11 rounded-xl border border-line bg-surface-solid px-4 py-2 text-sm font-medium disabled:opacity-60"
        >
          {workingMode === "benchmark" ? "Comparing image sizes…" : "Compare file sizes (no upload)"}
        </button>
      </details>
      {stats && (
        <section className="space-y-3 rounded-xl border border-line p-4" aria-label="Compression benchmark">
          <h3 className="font-semibold">Read-only comparison — {stats.pages} pages</h3>
          <p className="text-sm text-muted">
            Current profile: {mib(stats.legacyBytes)} MiB · Optimized: {mib(stats.optimizedBytes)} MiB
            · Potential WebP saving: {saving}% ({stats.optimizedPages} smaller pages)
          </p>
          <p className="text-sm text-muted">
            Original PDF: {mib(stats.originalBytes)} MiB · Current total: {mib(stats.originalBytes + stats.legacyBytes)} MiB · Optimized total: {mib(stats.originalBytes + stats.optimizedBytes)} MiB. Results are for this PDF in this browser; they do not represent all notes.
            Compare text, diagrams and equations before selecting the optimized profile.
          </p>
          {preview && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-sm font-medium">Page 1 — current</p>
                <img src={preview.old} alt="First-page preview using current WebP settings"
                  className="w-full rounded-lg border border-line" />
              </div>
              <div>
                <p className="mb-2 text-sm font-medium">Page 1 — optimized</p>
                <img src={preview.optimized} alt="First-page preview using optimized WebP settings"
                  className="w-full rounded-lg border border-line" />
              </div>
            </div>
          )}
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" checked={useOptimized}
              onChange={e => setUseOptimized(e.target.checked)} disabled={busy} />
            <span>Use optimized WebP for this draft&apos;s next conversion (optional). Review all pages before publishing.</span>
          </label>
        </section>
      )}
      {busy && progress && (
        <div className="rounded-xl border border-line p-4" role="status" aria-live="polite">
          <div className="flex justify-between gap-3 text-sm"><span>{message}</span><strong>{progress.done} / {progress.total} pages</strong></div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-solid" role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done} aria-label="PDF page progress">
            <div className="h-full rounded-full bg-accent-fill transition-all" style={{width:`${Math.min(100,Math.round(progress.done/Math.max(1,progress.total)*100))}%`}} />
          </div>
        </div>
      )}
      {busy && (
        <button
          type="button"
          onClick={() => controller.current?.abort()}
          className="ml-4 min-h-11 rounded-xl border border-line px-5 py-3"
        >
          Cancel conversion
        </button>
      )}
      {message && <p role="status" className={`text-sm ${failure ? "text-rose-500" : "text-muted"}`}>{message}</p>}
      {failure && <p className="text-sm text-muted">If the conversion stopped after uploading pages, use <strong>Reset converted pages</strong> below before retrying. Your original PDF remains safe.</p>}
    </div>
  );
}
