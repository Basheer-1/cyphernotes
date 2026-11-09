import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { resolveReader } from "./resolve-reader";
// React cache is request-scoped, not a public data cache.
export const getReader = cache(async () => resolveReader(await createClient()));
export async function requireReader() {
  const reader = await getReader();
  if (!reader) redirect("/verify");
  return reader;
}
