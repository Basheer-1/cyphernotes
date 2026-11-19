import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
export type StudentProfile = {
  student_name: string;
  student_id: string | null;
  verified_email: string;
  account_status: string;
  department: string | null;
  role: "student" | "contributor" | "admin" | "university_admin";
  profile_id: string;
  avatar_version: string | null;
};
/** Own-account data only; never use in shared caches or directory responses. */
export async function getStudentProfile(
  db: SupabaseClient,
): Promise<StudentProfile> {
  const { data, error } = await db.rpc("account_profile");
  if (
    error ||
    !data ||
    typeof data.student_name !== "string" ||
    typeof data.profile_id !== "string"
  )
    throw new Error("Unable to load your profile. Please sign in again.");
  return data as StudentProfile;
}
