"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { field, UUID } from "@/lib/notes/validation";
import {
  studentId,
  candidateEmail,
} from "../../../../../supabase/functions/student-auth/policy";
import type { ActionState } from "@/components/staff/action-form";
export async function manageStudent(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const id = studentId(form.get("student_id")),
    operation = field(form, "operation"),
    reason = field(form, "reason"),
    version = field(form, "generation");
  const email = candidateEmail(form.get("recovery_email"));
  if (
    !id ||
    !["suspend", "reactivate", "reset", "recover", "release"].includes(operation) ||
    reason.length < 5 ||
    reason.length > 500 ||
    /[\x00-\x1f\x7f]/.test(reason) ||
    !/^\d+$/.test(version) ||
    (operation === "recover" && !email)
  )
    return { error: "Check the operation, review reason and recovery email." };
  const db = await createClient();
  const { error } = await db.rpc("admin_manage_student", {
    p_student_id: id,
    p_operation: operation,
    p_reason: reason,
    p_expected_generation: Number(version),
    p_recovery_email: email,
  });
  if (error)
    return {
      error:
        "Unable to update. The record may have changed or the recovery target is unavailable. Reload and review.",
    };
  revalidatePath("/admin/students");
  revalidatePath("/", "layout");
  return {
    success:
      operation === "release"
        ? "Student ID released for a fresh registration. Previous sessions and personal library data were cleared; old public posts are hidden."
        : "Student status updated. Prior reader grants and pending codes were revoked. No email was sent.",
  };
}
export async function reviewRecovery(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const id = field(form, "id"),
    reason = field(form, "reason");
  if (!UUID.test(id) || reason.length < 5 || reason.length > 500)
    return { error: "Enter a review reason." };
  const db = await createClient();
  const { error } = await db.rpc("admin_review_student_recovery", {
    p_request_id: id,
    p_reason: reason,
  });
  if (error) return { error: "Unable to mark this request reviewed." };
  revalidatePath("/admin/students");
  return {
    success: "Review recorded. This does not change the account association.",
  };
}

export type StudentStatus = {
  student_id: string;
  student_name: string;
  field_code: string | null;
  verified_email: string | null;
  email_verified_at: string | null;
  account_status: string;
  claim_generation: number;
  recovery_pending: boolean;
};
export type LookupState = { record?: StudentStatus | null; error?: string };
/** POST body only: student identifiers never become generated query-string logs. */
export async function lookupStudent(
  _state: LookupState,
  form: FormData,
): Promise<LookupState> {
  await requireAdmin();
  const id = studentId(form.get("student_id"));
  if (!id) return { error: "Enter a valid Student ID." };
  const db = await createClient();
  const { data, error } = await db.rpc("admin_student_status", {
    p_student_id: id,
  });
  return error
    ? { error: "Student lookup is unavailable." }
    : data
      ? { record: data as StudentStatus }
      : { error: "No matching approved student." };
}
