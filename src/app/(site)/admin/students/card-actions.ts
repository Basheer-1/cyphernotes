"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/components/staff/action-form";

export async function reviewCard(_state: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = form.get("student_id"), decision = form.get("decision"), reason = form.get("reason");
  if (typeof id !== "string" || !/^[A-Z0-9-]{3,32}$/.test(id) ||
      (decision !== "approved" && decision !== "rejected") ||
      typeof reason !== "string" || reason.trim().length < 5 || reason.length > 500)
    return { error: "Select a decision and write a 5–500 character review reason." };
  const db = await createClient();
  const { error } = await db.rpc("admin_review_student_card", {
    p_student_id:id,p_decision:decision,p_reason:reason.trim()
  });
  if (error) return { error: "Review could not be saved. Reload the queue before retrying." };
  revalidatePath("/admin/students");
  return { success: `Student Card ${decision}. The decision has been recorded.` };
}
