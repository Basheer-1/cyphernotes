import { MAX_PAGES, MAX_EDGE, MAX_PAGE_BYTES, MAX_TOTAL_BYTES } from "./limits";
export async function convertPdf(
  bytes: Uint8Array,
  callbacks: {
    begin: (count: number, sha: string) => Promise<void>;
    page: (number: number, blob: Blob) => Promise<void>;
    progress: (text: string) => void;
    signal: AbortSignal;
  },
) {
  const { signal } = callbacks;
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
    await callbacks.begin(pdf.numPages, sha);
    let total = 0;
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
        let blob: Blob | null = null;
        for (const quality of [0.78, 0.6, 0.45]) {
          blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, "image/webp", quality),
          );
          if (blob && blob.type !== "image/webp")
            throw new Error(
              "This browser cannot encode WebP. Use a current Chrome or Firefox browser.",
            );
          if (blob?.type === "image/webp" && blob.size <= MAX_PAGE_BYTES) break;
        }
        if (!blob || blob.type !== "image/webp" || blob.size > MAX_PAGE_BYTES)
          throw new Error(`Page ${n} is too complex to fit the page limit.`);
        total += blob.size;
        if (total > MAX_TOTAL_BYTES)
          throw new Error(
            "Converted pages exceed 24 MiB. Split the PDF into smaller notes.",
          );
        signal.throwIfAborted();
        callbacks.progress(`Uploading page ${n} of ${pdf.numPages}…`);
        await callbacks.page(n, blob);
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
      }
    }
  } finally {
    signal.removeEventListener("abort", cancel);
    await task.destroy();
  }
}
