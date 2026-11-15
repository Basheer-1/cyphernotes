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
  // Identify the active submitted card BEFORE review. A rejection moves its
  // metadata to review history, so looking up the path afterwards is too late.
  const { data: cardPath, error: pathError } = await db.rpc("admin_student_card_path", {
    p_student_id: id,
  });
  if (pathError || typeof cardPath !== "string" ||
      !/^[0-9a-f-]{36}\\/[0-9a-f-]{36}\\.(jpg|png|webp)$/.test(cardPath))
    return { error: "The submitted card could not be located. No decision was saved." };
  const { error } = await db.rpc("admin_review_student_card", {
    p_student_id: id,
    p_expected_generation: Number(version),
    p_decision: decision,
    p_reason: reason,
  });
  if (error) return { error: "Review not saved. Recheck the student's status and deadline." };
  // Only delete after the decision has committed. Storage API removal deletes
  // the actual bytes; deleting storage.objects rows directly would not.
  // The admin remains authenticated and the student-cards DELETE policy permits
  // administrators to remove reviewed evidence.
  const { error: cleanupError } = await db.storage.from("student-cards").remove([cardPath]);
  revalidatePath("/admin/students/verification");
  revalidatePath("/admin/students");
  revalidatePath("/admin/students/cards");
  const outcome = decision === "rejected"
    ? "Correction requested. The student may upload a new card within 72 hours."
    : "Student identity approved.";
  if (cleanupError) {
    console.error("Student Card review saved, but post-review image cleanup failed.");
    return { success: `${outcome} Image cleanup did not complete; use the reviewed-card archive to retry deletion.` };
  }
  return { success: `${outcome} Card image deleted from private Storage; review history retained.` };
}
