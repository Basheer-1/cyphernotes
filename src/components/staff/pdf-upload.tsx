"use client";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { looksLikePdf, MAX_PDF_BYTES } from "@/lib/notes/validation";
import { prepareUpload, completeUpload } from "@/app/(site)/staff/notes/actions";

export function PdfUpload({ id }: { id: string }) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setMessage("Choose a PDF first.");
      return;
    }
    setBusy(true);
    setMessage("Checking PDF…");
    try {
      if (
        !file.size ||
        file.size > MAX_PDF_BYTES ||
        !looksLikePdf(new Uint8Array(await file.arrayBuffer()))
      ) {
        setMessage("Choose a valid PDF no larger than 20 MiB.");
        return;
      }
      const config = getSupabaseConfig();
      if (!config) {
        setMessage("Upload is not configured.");
        return;
      }
      setMessage("Preparing private upload…");
      const ticket = await prepareUpload(id);
      if (!ticket.ok) {
        setMessage(ticket.error);
        return;
      }
      // No browser session: only the short-lived, exact-path upload capability is used.
      const storage = createClient(config.url, config.key, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      }).storage;
      setMessage("Uploading PDF…");
      const { error } = await storage
        .from("notes")
        .uploadToSignedUrl(
          ticket.path,
          ticket.token,
          new Blob([file], { type: "application/pdf" }),
          { contentType: "application/pdf", upsert: false },
        );
      if (error) {
        setMessage(
          "Upload failed. Refresh the page to check whether it arrived, then retry if needed.",
        );
        return;
      }
      setMessage("Verifying uploaded PDF…");
      const result = await completeUpload(id);
      setMessage(result.error ?? result.success ?? "Upload complete.");
      if (fileRef.current) fileRef.current.value = "";
      router.refresh();
    } catch {
      setMessage(
        "Unable to finish the upload. Refresh to check the draft and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={upload} className="mt-5 space-y-4">
      <label className="block text-sm font-medium">
        PDF file <span className="text-muted">(maximum 20 MiB)</span>
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf,.pdf"
          required
          disabled={busy}
          className="mt-3 block w-full rounded-xl border border-line p-3 text-sm"
        />
      </label>
      <button
        disabled={busy}
        className="min-h-11 rounded-xl bg-accent-fill px-5 py-3 font-medium text-white disabled:opacity-60"
      >
        {busy ? "Uploading…" : "Upload PDF"}
      </button>
      <p role="status" aria-live="polite" className="text-sm text-muted">
        {message}
      </p>
    </form>
  );
}
