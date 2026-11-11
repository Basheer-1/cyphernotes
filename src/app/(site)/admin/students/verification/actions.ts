"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/components/staff/action-form";
import { studentId } from "../../../../../../supabase/functions/student-auth/policy";
export async function reviewStudentCard(_state: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = studentId(form.get("student_id"));
  const version = String(form.get("generation") ?? "");
  const decision = form.get("decision");
  const reason = String(form.get("reason") ?? "").trim();
  if (!id || !/^\d+$/.test(version) || !["approved","rejected"].includes(String(decision)) ||
      reason.length < 5 || reason.length > 500 || /[\x00-\x1f\x7f]/.test(reason))
    return { error: "Select a decision and enter a review reason (5–500 characters)." };
  const db = await createClient();
  const { data: path } = await db.rpc("admin_student_card_path", { p_student_id: id });
  const { error } = await db.rpc("admin_review_student_card", {
    p_student_id: id,
    p_expected_generation: Number(version),
    p_decision: decision,
    p_reason: reason,
  });
  if (error) return { error: "Review not saved. Recheck the student's status and deadline." };
  let warning = "";
  if (typeof path === "string") {
    const { error: removalError } = await db.storage.from("student-cards").remove([path]);
    if (removalError) warning = " Card removal needs manual cleanup.";
  }
  revalidatePath("/admin/students/verification");
  revalidatePath("/admin/students");
  return { success: "Review recorded. Private card removed after review where permitted." + warning };
}
