"use server";
import { revalidatePath } from "next/cache";
import { requireReader } from "@/lib/students/access";
import { applicationInput } from "@/lib/contributors/validation";
import type { ActionState } from "@/components/staff/action-form";
export async function applyContributor(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { db, role } = await requireReader();
  if (role !== "student")
    return { error: "This account already has staff access." };
  const input = applicationInput(form);
  if (!input)
    return {
      error:
        "Enter an 11-digit Pakistani mobile number, e.g. 03001234567. Keep the optional reason within 1,000 characters on one line.",
    };
  const { error } = await db.rpc("apply_contributor", {
    p_phone: input.phone,
    p_reason: input.reason,
  });
  if (error) {
    // Distinguish a real pending application from a failed insert.
    // The RPC never returns sensitive internal errors to the browser.
    const status = await db.rpc("my_applications");
    if (!status.error && status.data) {
      const applications = status.data.applications as Array<{
        status: string;
        updated_at: string;
      }>;
      const active = applications.find(
        (a) => a.status === "pending" || a.status === "under_review",
      );
      if (active) {
        revalidatePath("/profile/contribute");
        return {
          success: "Your application is under review. You do not need to submit it again.",
        };
      }
      const recent = applications.some(
        (a) => (a.status === "rejected" || a.status === "approved") &&
          Date.parse(a.updated_at) > Date.now() - 7 * 24 * 60 * 60 * 1000,
      );
      const events = status.data.events as Array<{
        action: string;
        created_at: string;
      }>;
      const recentRevocation = events.some(
        (e) => e.action === "revoked" &&
          Date.parse(e.created_at) > Date.now() - 7 * 24 * 60 * 60 * 1000,
      );
      if (recent || recentRevocation) {
        return { error: "You can apply again seven days after your last decision or revocation." };
      }
    }
    return {
      error: "We could not save your application. Nothing has been confirmed yet. Please retry or contact the team if the problem continues.",
    };
  }
  revalidatePath("/profile/contribute");
  revalidatePath("/admin/contributors");
  return {
    success:
      "Application submitted. The team will review it and contact you if needed.",
  };
}
