import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Edge rechecks the real JWT, current staff role, ownership and draft state. */
export async function invokeNoteMedia(db: SupabaseClient, body: Record<string, unknown>) {
  const { data, error } = await db.functions.invoke("note-media", { body });
  if (error) {
    const detail = "context" in error && error.context instanceof Response
      ? await error.context.json().catch(() => null) : null;
    throw new Error(typeof detail?.error === "string" ? detail.error.slice(0, 200) : "Private media storage is temporarily unavailable.");
  }
  if (!data || data.error) throw new Error("Private media request failed.");
  return data;
}
