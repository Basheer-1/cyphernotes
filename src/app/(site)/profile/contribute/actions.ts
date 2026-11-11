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
  const { data: verification, error: statusError } = await db.rpc("student_verification_status");
  if (statusError || verification?.status !== "verified")
    return { error: "Your Student Card must be approved before applying as a contributor." };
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
    }
    return {
      error: "Your application was not saved. Please try again or contact the team if the issue continues.",
    };
  }
  revalidatePath("/profile/contribute");
  revalidatePath("/admin/contributors");
  return {
    success:
      "Application submitted. The team will review it and contact you if needed.",
  };
}
