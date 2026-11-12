"use server";
import { revalidatePath } from "next/cache";
import { getReader } from "@/lib/students/access";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/components/staff/action-form";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function submitSupportClaim(
  _state: ActionState, form: FormData,
): Promise<ActionState> {
  // The form only records a claim. Never call a payment gateway or mark it paid.
  if (form.get("website")) return { success: "Thank you for your interest." };
  const started = Number(form.get("started_at"));
  if (!Number.isSafeInteger(started) || Date.now()-started < 3000 ||
      Date.now()-started > 86400000)
    return { error: "Please spend a moment reviewing the payment details. Refresh an expired form." };
  if (form.get("consent") !== "yes")
    return { error: "Please confirm that you understand this is an optional contribution." };
  const id = form.get("method_id");
  const amount = Number(form.get("amount"));
  const ref = String(form.get("reference") ?? "").trim();
  const name = String(form.get("name") ?? "").trim();
  const phone = String(form.get("phone") ?? "").trim();
  const note = String(form.get("note") ?? "").trim();
  if (typeof id !== "string" || !UUID.test(id) ||
      !Number.isFinite(amount) || amount < 1 || amount > 1000000 ||
      !Number.isInteger(amount*100) ||
      !/^[A-Za-z0-9][A-Za-z0-9 /._-]{4,119}$/.test(ref) ||
      name.length > 100 || !/^\+923[0-9]{9}$/.test(phone) || note.length > 350)
    return { error: "Check your amount (PKR), transfer reference and optional note." };
  const reader = await getReader();
  const db = reader?.db ?? await createClient();
  const { error } = await db.rpc("submit_support_claim", {
    p_method_id: id, p_amount: amount, p_reference: ref,
    p_name: name, p_phone: phone, p_note: note,
    p_public_name: form.get("public_name") === "yes",
    p_public_amount: form.get("public_amount") === "yes",
  });
  if (error) {
    if (error.code === "23505")
      return { error: "This transfer reference has already been submitted for this payment method. Please contact the team if this is your transfer." };
    if (error.code === "42501")
      return { error: "Student Card verification is required before submitting a support claim." };
    if (error.message.includes("limit"))
      return { error: "Too many submissions. Please try again tomorrow or contact the team." };
    return { error: "We could not save this claim. Check your details or try later. No payment was collected by this form." };
  }
  revalidatePath("/support");
  revalidatePath("/admin/support");
  return { success: "Your transfer claim was received and is pending manual bank verification. This is not a payment receipt. If needed, contact the team with your transfer reference." };
}
