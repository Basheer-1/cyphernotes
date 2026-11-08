import "server-only";
import { connection } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
/** Request-scoped form data: never embed a build-time timestamp in a cached form. */
export async function getContactFormState() {
  await connection();
  const siteKey = process.env.TURNSTILE_SITE_KEY ?? "";
  return {
    startedAt: Date.now(),
    siteKey,
    configured: Boolean(getSupabaseConfig()) && Boolean(siteKey),
  };
}
