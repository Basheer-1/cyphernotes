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
  if (error)
    return {
      error:
        "Unable to submit. You may already have an active request or need to wait seven days after your last decision. Refresh to see your status.",
    };
  revalidatePath("/profile/contribute");
  revalidatePath("/admin/contributors");
  return {
    success:
      "Application submitted. The team will review it and contact you if needed.",
  };
}
