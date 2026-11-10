import "server-only";
import { getReader, hasStudentIdentity } from "@/lib/students/access";
import { connection } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { getStudentProfile } from "@/lib/students/profile";
/** Request-scoped form data: never embed a build-time timestamp in a cached form. */
export async function getContactFormState() {
  await connection();
  const siteKey = process.env.TURNSTILE_SITE_KEY ?? "";
  const reader = await getReader();
  const student = await hasStudentIdentity(reader);
  const department = student && reader ? (await getStudentProfile(reader.db)).department : null;
  return {
    student,
    department,
    startedAt: Date.now(),
    siteKey,
    configured: Boolean(getSupabaseConfig()) && Boolean(siteKey),
  };
}
