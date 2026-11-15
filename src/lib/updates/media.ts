import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
/** Never store presigned R2 links in the database or public caches. */
export async function updateCoverUrl(db: SupabaseClient, id: string, hasCover: boolean) {
  if (!hasCover) return null;
  try {
    const { data, error } = await db.functions.invoke("updates-media", { body: { op: "read", id } });
    if (error || typeof data?.url !== "string" || !data.url.startsWith("https://")) return null;
    return data.url as string;
  } catch { return null; }
}
