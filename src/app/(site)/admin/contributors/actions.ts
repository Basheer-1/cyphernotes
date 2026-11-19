"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin, requireContentAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { field, UUID } from "@/lib/notes/validation";
import type { ActionState } from "@/components/staff/action-form";
export async function reviewApplication(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireContentAdmin();
  const db = await createClient();
  const id = field(form, "id"),
    status = field(form, "status"),
    expected = field(form, "expected"),
    reason = field(form, "reason");
  if (
    !UUID.test(id) ||
    !["under_review", "approved", "rejected"].includes(status) ||
    !["pending", "under_review"].includes(expected) ||
    reason.length > 500 ||
    (status === "rejected" && reason.length < 5)
  )
    return {
      error: "Check the decision and reason (5–500 characters for rejection).",
    };
  const { error } = await db.rpc("review_contributor", {
    p_id: id,
    p_status: status,
    p_expected_status: expected,
    p_reason: reason,
  });
  if (error)
    return {
      error:
        "Decision not saved. Reload: the application or verified identity may have changed.",
    };
  revalidatePath("/", "layout");
  return { success: "Decision saved." };
}
export async function revokeContributor(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireContentAdmin();
  const db = await createClient();
  const user = field(form, "user"),
    reason = field(form, "reason");
  if (!UUID.test(user) || reason.length < 5 || reason.length > 500)
    return { error: "Enter a reason (5–500 characters)." };
  const { error } = await db.rpc("revoke_contributor", {
    p_user: user,
    p_reason: reason,
  });
  if (error)
    return {
      error:
        "Unable to revoke. Reload and check this account is still a contributor.",
    };
  revalidatePath("/", "layout");
  return {
    success: "Contributor access revoked. Notes and account preserved.",
  };
}

/** Admin-only correction: releases a number from a mistaken/test application,
 * preserving the student's role, notes and application history. */
export async function unlinkContributorPhone(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const applicationId = field(form, "application_id");
  const reason = field(form, "reason");
  if (!UUID.test(applicationId) || reason.length < 5 || reason.length > 500)
    return { error: "Select a valid application and enter a reason (5–500 characters)." };
  const db = await createClient();
  const { error } = await db.rpc("admin_unlink_contributor_phone", {
    p_application: applicationId,
    p_reason: reason,
  });
  if (error) return { error: "Unable to unlink this phone. Check the application and retry." };
  revalidatePath("/admin/contributors");
  revalidatePath("/profile/contribute");
  return { success: "Phone unlinked. The existing account, role and notes were preserved." };
}
