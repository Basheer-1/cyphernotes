"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { convertPdf } from "@/lib/media/convert";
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
  const controller = useRef<AbortController | null>(null);
  const router = useRouter();
  useEffect(() => () => controller.current?.abort(), []);
  async function convert() {
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    setMessage("Loading the private PDF…");
    try {
      const config = getSupabaseConfig();
      if (!config) throw new Error("Conversion is not configured.");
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
      const storage = createClient(config.url, config.key, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
        global: {
          fetch: (input, init) =>
            fetch(input, { ...init, signal: abort.signal }),
        },
      }).storage;
      let renderId = "";
      await convertPdf(new Uint8Array(await blob.arrayBuffer()), {
        signal: abort.signal,
        progress: setMessage,
        begin: async (count, sha) => {
          const result = await beginRender(id, count, sha);
          if (!result.ok) throw new Error(result.error);
          renderId = result.renderId;
        },
        page: async (number, image) => {
          const ticket = await pageUploadTicket(id, renderId, number);
          if (!ticket.ok) throw new Error(ticket.error);
          const { error } = await storage
            .from("note-pages")
            .uploadToSignedUrl(ticket.path, ticket.token, image, {
              contentType: "image/webp",
              cacheControl: "0",
              upsert: false,
            });
          if (error)
            throw new Error(
              "Page upload failed. Reset conversion before retrying.",
            );
        },
      });
      setMessage("Verifying and sealing converted pages…");
      const result = await mediaOperation(id, "finalize", renderId);
      if (result.error) throw new Error(result.error);
      setMessage(result.success ?? "Conversion complete.");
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
      router.refresh();
    }
  }
  return (
    <div className="mt-5 space-y-4">
      <p className="text-sm text-muted">
        Convert every page to watermarked WebP in this browser. Keep this tab
        open. Maximum 60 pages; the original stays private.
      </p>
      <button
        type="button"
        onClick={convert}
        disabled={busy}
        className="min-h-11 rounded-xl bg-accent-fill px-5 py-3 font-medium text-white disabled:opacity-60"
      >
        {busy ? "Converting…" : "Convert PDF to pages"}
      </button>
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
