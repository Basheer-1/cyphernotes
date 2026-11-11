"use server";
import { revalidatePath } from "next/cache";
import { requireReader } from "@/lib/students/access";
import type { ActionState } from "@/components/staff/action-form";

const MAX_SIZE = 3 * 1024 * 1024;
function imageFormat(bytes: Uint8Array) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return { ext: "jpg", type: "image/jpeg" };
  if (bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((b,i) => b === bytes[i]))
    return { ext: "png", type: "image/png" };
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0,4)) === "RIFF" && String.fromCharCode(...bytes.slice(8,12)) === "WEBP")
    return { ext: "webp", type: "image/webp" };
  return null;
}
export async function uploadStudentCard(_state: ActionState, form: FormData): Promise<ActionState> {
  const reader = await requireReader();
  const { data: verification, error: statusError } = await reader.db.rpc("student_card_status");
  if (statusError || !verification || !["pending","rejected"].includes(verification.status) ||
      verification.submitted || Date.parse(verification.expires_at) <= Date.now())
    return { error: "Card upload is unavailable. Refresh and check your verification status." };
  const photo = form.get("card");
  if (!(photo instanceof File) || photo.size < 64 || photo.size > MAX_SIZE)
    return { error: "Select a JPG, PNG or WebP photo no larger than 3 MB." };
  const bytes = new Uint8Array(await photo.arrayBuffer());
  const image = imageFormat(bytes);
  if (!image || photo.type !== image.type)
    return { error: "Invalid image. Please select a genuine JPG, PNG or WebP file." };
  const path = `${reader.user.id}/${crypto.randomUUID()}.${image.ext}`;
  const { error: uploaded } = await reader.db.storage.from("student-cards")
    .upload(path, bytes, { contentType: image.type, upsert: false, cacheControl: "0" });
  if (uploaded) return { error: "Upload failed. Check your file and try again." };
  const { error: submission } = await reader.db.rpc("submit_student_card", { p_path: path });
  if (submission) {
    await reader.db.storage.from("student-cards").remove([path]);
    return { error: "Your upload could not be submitted. Please retry." };
  }
  revalidatePath("/profile/verify-card");
  return { success: "Student Card submitted. An admin will review it." };
}
