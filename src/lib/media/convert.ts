import { MAX_PAGES, MAX_EDGE, MAX_PAGE_BYTES, MAX_TOTAL_BYTES } from "./limits";
export type ConversionProfile = "legacy" | "optimized" | "benchmark";
export type ConversionStats = {
  pages: number;
  originalBytes: number;
  legacyBytes: number;
  optimizedBytes: number;
  selectedBytes: number;
  optimizedPages: number;
};

/** Browser-only encoder: the benchmark NEVER issues a render ticket or upload. */
async function encodeWebp(canvas: HTMLCanvasElement, qualities: readonly number[]) {
  let blob: Blob | null = null;
  for (const quality of qualities) {
    blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", quality));
    if (blob && blob.type !== "image/webp") {
      throw new Error("This browser cannot encode WebP. Use Chrome or Firefox.");
    }
    if (blob && blob.size <= MAX_PAGE_BYTES) return blob;
  }
  if (!blob || blob.type !== "image/webp" || blob.size > MAX_PAGE_BYTES) {
    throw new Error("This page exceeds the 1 MiB WebP limit.");
  }
  return blob;
}

async function optimizedWebp(source: HTMLCanvasElement, dense: boolean) {
  // Keep dense text and mathematical notation at higher resolution.
  // Optimization is intentionally conservative; visual approval remains necessary.
  const targetEdge = dense ? 1500 : 1400;
  const factor = Math.min(1, targetEdge / Math.max(source.width, source.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(source.width * factor));
  canvas.height = Math.max(1, Math.round(source.height * factor));
  try {
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Canvas is unavailable.");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    return await encodeWebp(canvas, [0.7, 0.64, 0.56]);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function convertPdf(
  bytes: Uint8Array,
  callbacks: {
    begin: (count: number, sha: string) => Promise<void>;
    page: (number: number, blob: Blob) => Promise<void>;
    progress: (text: string) => void;
    signal: AbortSignal;
    profile?: ConversionProfile;
    comparePage?: (page: number, original: Blob, optimized: Blob) => void;
  },
): Promise<ConversionStats> {
  const { signal } = callbacks;
  const profile = callbacks.profile ?? "legacy";
  const stats: ConversionStats = { pages: 0, originalBytes: bytes.byteLength, legacyBytes: 0, optimizedBytes: 0, selectedBytes: 0, optimizedPages: 0 };
  signal.throwIfAborted();
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new Uint8Array(bytes).buffer,
  );
  const sha = Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  if (typeof window !== "undefined")
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
  const task = pdfjs.getDocument({
    data: bytes,
    maxImageSize: 16000000,
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/",
    iccUrl: "/pdfjs/iccs/",
    stopAtErrors: true,
  });
  const cancel = () => {
    void task.destroy();
  };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const pdf = await task.promise;
    if (pdf.numPages < 1 || pdf.numPages > MAX_PAGES)
      throw new Error(`Use PDFs with 1–${MAX_PAGES} pages.`);
    signal.throwIfAborted();
    if (profile !== "benchmark") await callbacks.begin(pdf.numPages, sha);
    stats.pages = pdf.numPages;
    for (let n = 1; n <= pdf.numPages; n++) {
      signal.throwIfAborted();
      callbacks.progress(`Converting page ${n} of ${pdf.numPages}…`);
      const page = await pdf.getPage(n),
        base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: Math.min(2, MAX_EDGE / Math.max(base.width, base.height)),
      });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      try {
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("Canvas is unavailable.");
        const rendering = page.render({
          canvas,
          canvasContext: context,
          viewport,
          background: "white",
        });
        const cancelRender = () => rendering.cancel();
        signal.addEventListener("abort", cancelRender, { once: true });
        try {
          await rendering.promise;
        } finally {
          signal.removeEventListener("abort", cancelRender);
        }
        context.save();
        context.translate(canvas.width / 2, canvas.height / 2);
        context.rotate(-Math.PI / 6);
        context.font = `600 ${Math.max(22, Math.round(canvas.width / 15))}px sans-serif`;
        context.textAlign = "center";
        context.fillStyle = "rgba(38,77,102,0.16)";
        for (
          let y = -canvas.height;
          y <= canvas.height;
          y += Math.max(150, canvas.width / 3)
        )
          context.fillText("SMIUNotes.com", 0, y);
        context.restore();
        // Legacy baseline remains byte-for-byte equivalent in codec settings.
        const legacy = await encodeWebp(canvas, [0.78, 0.6, 0.45]);
        stats.legacyBytes += legacy.size;
        let selected = legacy;
        let optimized = legacy;
        if (profile !== "legacy") {
          // Text density: only reduce resolution of sparse pages more aggressively.
          const text = await page.getTextContent().catch(() => null);
          const dense = !text || text.items.length > 100;
          // Optimization is optional; a difficult page must never break a
          // conversion that the existing encoder can handle.
          optimized = await optimizedWebp(canvas, dense).catch(() => legacy);
          // Never increase storage; keep baseline on low-impact outcomes.
          if (optimized.size <= legacy.size * 0.9) {
            selected = optimized;
            stats.optimizedPages++;
          }
        }
        stats.optimizedBytes += selected.size;
        stats.selectedBytes += profile === "legacy" ? legacy.size : selected.size;
        if (profile === "benchmark") {
          if (n === 1) callbacks.comparePage?.(n, legacy, selected);
          callbacks.progress(`Compared page ${n} of ${pdf.numPages}…`);
          continue; // No signed upload tickets, no database writes.
        }
        if (stats.selectedBytes > MAX_TOTAL_BYTES)
          throw new Error("Converted pages exceed 24 MiB. Split the PDF into smaller notes.");
        signal.throwIfAborted();
        callbacks.progress(`Uploading page ${n} of ${pdf.numPages}…`);
        await callbacks.page(n, selected);
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
      }
    }
    return stats;
  } finally {
    signal.removeEventListener("abort", cancel);
    await task.destroy();
  }
}
