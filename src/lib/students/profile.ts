import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
export type StudentProfile = {
  student_name: string;
  student_id: string;
  verified_email: string;
  account_status: string;
};
/** Current signed-in identity only; never a directory lookup or shared cache. */
export async function getStudentProfile(
  db: SupabaseClient,
): Promise<StudentProfile> {
  const { data, error } = await db.rpc("current_student_profile");
  if (
    error ||
    !data ||
    typeof data.student_name !== "string" ||
    typeof data.student_id !== "string" ||
    typeof data.verified_email !== "string"
  )
    throw new Error(
      "Unable to load your profile. Please refresh or sign in again.",
    );
  return data as StudentProfile;
}
