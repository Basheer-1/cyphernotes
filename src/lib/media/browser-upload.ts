"use client";

import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";

export type MediaUploadTicket =
  | { provider: "supabase"; path: string; token: string }
  | { provider: "r2"; url: string; headers: Record<string, string> };

/**
 * Short-lived, exact-path capabilities only. No storage secrets or long-lived
 * access keys are sent to the browser. Both provider paths are selected by the
 * authenticated Edge function rather than a client-side environment switch.
 */
export async function uploadWithMediaTicket(
  ticket: MediaUploadTicket,
  blob: Blob,
  bucket: "notes" | "note-pages",
  signal?: AbortSignal,
) {
  if (ticket.provider === "r2") {
    const response = await fetch(ticket.url, {
      method: "PUT",
      headers: ticket.headers,
      body: blob,
      signal,
      cache: "no-store",
      referrerPolicy: "no-referrer",
    });
    if (!response.ok) throw Error("Private R2 upload failed (HTTP " + response.status + ").");
    return;
  }
  const config = getSupabaseConfig();
  if (!config) throw Error("Private upload is not configured.");
  const db = createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    ...(signal ? { global: { fetch: (input, init) => fetch(input, { ...init, signal }) } } : {}),
  });
  const { error } = await db.storage.from(bucket).uploadToSignedUrl(
    ticket.path,
    ticket.token,
    blob,
    { contentType: bucket === "notes" ? "application/pdf" : "image/webp", upsert: false },
  );
  if (error) throw Error("Private Supabase upload failed.");
}
