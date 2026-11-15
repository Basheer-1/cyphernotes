import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";
import type { UploadTicket } from "../../../supabase/functions/note-media/storage";

/** Only an exact-object capability reaches the browser, never storage credentials. */
export async function uploadMedia(ticket: UploadTicket, bucket: "notes" | "note-pages", blob: Blob, signal?: AbortSignal) {
  if (ticket.provider === "r2") {
    const response = await fetch(ticket.url, { method: "PUT", headers: ticket.headers, body: blob, signal, credentials: "omit" });
    if (!response.ok) throw new Error("Private upload failed. Refresh before retrying.");
    return;
  }
  const config = getSupabaseConfig();
  if (!config) throw new Error("Upload is not configured.");
  const storage = createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, signal }) },
  }).storage;
  const { error } = await storage.from(bucket).uploadToSignedUrl(ticket.path, ticket.token, blob, {
    contentType: bucket === "notes" ? "application/pdf" : "image/webp", cacheControl: "0", upsert: false,
  });
  if (error) throw new Error("Private upload failed. Refresh before retrying.");
}
