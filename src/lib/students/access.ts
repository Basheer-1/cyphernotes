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

/** Contributor promotion preserves the student's verified Contact identity. */
export async function hasStudentIdentity(
  reader: Awaited<ReturnType<typeof getReader>>,
) {
  if (!reader) return false;
  if (reader.role === "student") return true;
  const { data, error } = await reader.db.rpc("student_reader_profile");
  if (error)
    throw new Error("Unable to verify your account identity. Please retry.");
  return typeof data === "string" && Boolean(data);
}
