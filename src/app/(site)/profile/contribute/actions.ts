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
    if (error.code === "23505") return {
      error: "This phone number is already associated with another student's contributor application. Please use your own unique number.",
    };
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

export async function updateContributorPhone(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { db } = await requireReader();
  const value = form.get("phone");
  if (typeof value !== "string" || !/^03[0-9]{9}$/.test(value))
    return { error: "Enter your own valid 11-digit Pakistani mobile number." };
  const phone = "+92" + value.slice(1);
  const oldRaw = form.get("existing_phone");
  const oldPhone = typeof oldRaw === "string" && /^03[0-9]{9}$/.test(oldRaw)
    ? "+92" + oldRaw.slice(1) : null;
  const { data: status, error: statusError } = await db.rpc("my_contributor_phone_status");
  if (statusError || !status?.has_application)
    return { error: "You need an existing contributor application to change contact details." };
  if (status?.has_phone && !oldPhone)
    return { error: "Enter your existing phone number before changing it." };
  const { error } = await db.rpc("update_my_contributor_phone", {
    p_phone: phone, p_existing_phone: oldPhone,
  });
  if (error) {
    if (error.code === "23505") return {
      error: "Another student already uses this number. Please provide your own unique contact number.",
    };
    if (error.code === "P0001") return {
      error: "Your existing phone number did not match our record. Check it and try again.",
    };
    return { error: "Phone number was not updated. Check your student verification and try again." };
  }
  revalidatePath("/profile/contribute");
  revalidatePath("/admin/contributors");
  return { success: "Your contributor contact number is updated." };
}
