"use server";
import { revalidatePath } from "next/cache";
import { getReader } from "@/lib/students/access";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/components/staff/action-form";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PROOF_SIZE = 2_500_000;
function detectProof(bytes: Uint8Array): { mime: string; ext: string } | null {
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return { mime: "image/jpeg", ext: "jpg" };
  if (bytes.length >= 8 &&
      [0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a].every((v,i) => bytes[i] === v))
    return { mime: "image/png", ext: "png" };
  if (bytes.length >= 12 && new TextDecoder("ascii").decode(bytes.slice(0,4)) === "RIFF" &&
      new TextDecoder("ascii").decode(bytes.slice(8,12)) === "WEBP")
    return { mime: "image/webp", ext: "webp" };
  return null;
}

export async function submitSupportClaim(
  _state: ActionState, form: FormData,
): Promise<ActionState> {
  // A submitted bank screenshot is never proof of actual funds received.
  if (form.get("website")) return { success: "Thank you for your interest." };
  const started = Number(form.get("started_at"));
  if (!Number.isSafeInteger(started) || Date.now()-started < 3000 ||
      Date.now()-started > 86400000)
    return { error: "Please review the payment details and refresh an expired form." };
  if (form.get("consent") !== "yes")
    return { error: "Please confirm that this contribution is optional." };
  const id = form.get("method_id");
  const amount = Number(form.get("amount"));
  const name = String(form.get("name") ?? "").trim();
  const phone = String(form.get("phone") ?? "").trim();
  const note = String(form.get("note") ?? "").trim();
  if (typeof id !== "string" || !UUID.test(id) ||
      !Number.isFinite(amount) || amount < 1 || amount > 1000000 ||
      !Number.isInteger(amount*100) || name.length > 100 ||
      !/^03[0-9]{9}$/.test(phone) || note.length > 350)
    return { error: "Check your amount, 11-digit phone number and optional message." };
  const file = form.get("proof");
  if (!file || typeof file === "string" || !("arrayBuffer" in file) ||
      file.size < 2000 || file.size > MAX_PROOF_SIZE)
    return { error: "Please select a JPG, PNG or WebP receipt between 2 KB and 2.5 MB." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = detectProof(bytes);
  if (!kind)
    return { error: "Receipt is not a valid JPG, PNG or WebP image." };

  const reader = await getReader();
  const db = reader?.db ?? await createClient();
  const { data, error } = await db.rpc("reserve_support_proof_claim", {
    p_method_id: id, p_amount: amount, p_name: name, p_phone: phone,
    p_note: note, p_ext: kind.ext,
    p_public_name: form.get("public_name") === "yes",
    p_public_amount: form.get("public_amount") === "yes",
  });
  if (error) {
    if (error.code === "42501")
      return { error: "Your Student Card must be verified before submitting support." };
    if (error.message.includes("limit"))
      return { error: "Too many submissions. Please try again later." };
    return { error: "Unable to reserve a secure receipt slot. No payment was collected by this form." };
  }
  const claimId: unknown = data?.id;
  const path: unknown = data?.path;
  if (typeof claimId !== "string" || !UUID.test(claimId) ||
      typeof path !== "string" || path !== `${claimId}.${kind.ext}`)
    return { error: "Unexpected upload reservation. Please contact the team." };

  const { error: uploadError } = await db.storage.from("support-receipts")
    .upload(path, bytes, { contentType: kind.mime, cacheControl: "0", upsert: false });
  if (uploadError) {
    // Only incomplete reservations may be cancelled; retain audited real submissions.
    await db.rpc("cancel_support_proof", { p_id: claimId });
    return { error: "Receipt upload failed. Please retry with a smaller JPG/PNG/WebP image." };
  }
  const { error: finalizeError } = await db.rpc("finalize_support_proof", { p_id: claimId });
  if (finalizeError)
    return { error: "Your receipt uploaded, but its review submission could not be finalized. Contact the team before making another transfer." };
  revalidatePath("/support");
  revalidatePath("/admin/support");
  return { success: "Receipt received for manual review. Your support claim remains pending until the admin independently verifies the bank transfer." };
}
