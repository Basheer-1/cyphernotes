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
    setMessage("Loading the private PDF…");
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
        progress: setMessage,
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
      setMessage(`${result.success ?? "Conversion complete."} Uploaded ${mib(outcome.selectedBytes)} MiB of watermarked WebP pages.`);
    } catch (error) {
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
      <p className="text-sm text-muted">
        Convert every page to watermarked WebP in this browser. Keep this tab
        open. Maximum 60 pages; the original stays private.
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => void convert(true)}
          disabled={busy}
          className="min-h-11 rounded-xl border border-line bg-surface-solid px-5 py-3 font-medium text-foreground disabled:opacity-60"
        >
          {workingMode === "benchmark" ? "Comparing…" : "Compare WebP sizes (no upload)"}
        </button>
        <button
          type="button"
          onClick={() => void convert(false)}
          disabled={busy}
          className="min-h-11 rounded-xl bg-accent-fill px-5 py-3 font-medium text-white disabled:opacity-60"
        >
          {workingMode === "convert" ? "Converting…" : "Convert PDF to pages"}
        </button>
      </div>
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
            <span>Use optimized WebP for this draft's next conversion (optional). Review all pages before publishing.</span>
          </label>
        </section>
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
      <p role="status" className="text-sm text-muted">
        {message}
      </p>
    </div>
  );
}
