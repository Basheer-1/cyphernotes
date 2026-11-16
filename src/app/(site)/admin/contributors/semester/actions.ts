"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { field } from "@/lib/notes/validation";
import type { ActionState } from "@/components/staff/action-form";

export async function assignContributorSemester(
  _previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const studentId=field(form,"student_id").toUpperCase();
  const semester=Number(field(form,"semester"));
  if (!/^[A-Z]{2,4}-\d{2}[FS]-\d{3,4}$/.test(studentId) ||
      !Number.isInteger(semester) || semester<1 || semester>8)
    return { error: "Enter a valid SMIU Student ID and semester (1–8)." };
  const db=await createClient();
  const {error}=await db.rpc("admin_assign_contributor_semester",{
    p_student_id:studentId,p_semester:semester,
  });
  if(error) return { error: "Could not assign semester. Check that Student Card and account verification are approved." };
  revalidatePath("/staff/notes/new");
  revalidatePath("/admin/contributors/semester");
  return {success:`Semester ${semester} assigned to the verified account. Their available upload subjects are now limited to their recorded department and this semester.`};
}
