import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { UUID } from "@/lib/notes/validation";

// SEO must see exactly the anonymous published catalogue, even for an admin's
// request. Never pass cookies, privileged keys, drafts or signed image URLs.
async function anonymousClient() {
  await connection();
  const config = getSupabaseConfig();
  if (!config) throw new Error("Public catalogue configuration is missing.");
  return createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
}

export const getPublicNoteMetadata = cache(async (id: string) => {
  if (!UUID.test(id)) return null;
  const db = await anonymousClient();
  const { data, error } = await db.from("notes").select("id,title,description,is_sensitive")
    .eq("id", id).eq("status", "published").not("active_render_id", "is", null).maybeSingle();
  if (error) throw new Error("Unable to load published note metadata.");
  return data;
});

export async function getSitemapNotes(limit = 49000) {
  const db = await anonymousClient();
  const notes: { id: string; updated_at: string }[] = [];
  // Stable ordering and pagination avoid PostgREST's default 1,000-row truncation.
  // Reserve space for static pages within the sitemap protocol's 50,000 URLs.
  for (let start = 0; start < limit; start += 1000) {
    const { data, error } = await db.from("notes").select("id,updated_at")
      .eq("status", "published").not("active_render_id", "is", null)
      .order("id").range(start, Math.min(start + 999, limit - 1));
    if (error) throw new Error("Unable to generate the published notes sitemap.");
    notes.push(...data);
    if (data.length < 1000) break;
  }
  return notes;
}

/** Public SMIU updates only. Anonymous read avoids indexing drafts and private student data. */
export async function getSitemapUpdates(limit = 49000) {
  const db = await anonymousClient();
  const updates: { slug: string; updated_at: string }[] = [];
  for (let start = 0; start < limit; start += 1000) {
    const { data, error } = await db.from("university_updates")
      .select("slug,updated_at").eq("status", "published")
      .order("slug").range(start, Math.min(start + 999, limit - 1));
    if (error) throw new Error("Unable to generate published updates sitemap.");
    updates.push(...data);
    if (data.length < 1000) break;
  }
  return updates;
}
