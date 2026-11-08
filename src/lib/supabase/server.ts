import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { getSupabaseConfig } from "./config";

export async function createClient() {
  // Auth initialization/expiry checks read the clock inside Supabase. Wait for a
  // real request before constructing it; callers render beneath Suspense.
  // This client and its private session must never enter a shared cache.
  await connection();
  const config = getSupabaseConfig();
  if (!config) throw new Error("Supabase public configuration is missing.");
  const cookieStore = await cookies();
  return createServerClient(config.url, config.key, {
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Server Components cannot write cookies. The proxy refreshes them first.
        }
      },
    },
  });
}
