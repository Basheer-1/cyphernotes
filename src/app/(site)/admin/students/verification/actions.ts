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
  const { error } = await db.rpc("admin_review_student_card", {
    p_student_id: id,
    p_expected_generation: Number(version),
    p_decision: decision,
    p_reason: reason,
  });
  if (error) return { error: "Review not saved. Recheck the student's status and deadline." };
  revalidatePath("/admin/students/verification");
  revalidatePath("/admin/students");
  revalidatePath("/admin/students/cards");
  return { success: decision === "rejected" ? "Correction requested. Student account remains active and can upload a new card within 72 hours. Previous evidence remains securely archived." : "Student identity approved. Card securely retained for future checks." };
}
