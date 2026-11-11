"use server";

import { revalidatePath } from "next/cache";
import { requireReader } from "@/lib/students/access";
import type { ActionState } from "@/components/staff/action-form";

const MAX_BYTES = 2_500_000;
function detectImage(bytes: Uint8Array): { mime: string; ext: string } | null {
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return { mime: "image/jpeg", ext: "jpg" };
  if (bytes.length >= 8 && bytes[0] === 0x89 &&
      [0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a].every((v,i) => bytes[i+1] === v))
    return { mime: "image/png", ext: "png" };
  if (bytes.length >= 12 && new TextDecoder("ascii").decode(bytes.slice(0,4)) === "RIFF" &&
      new TextDecoder("ascii").decode(bytes.slice(8,12)) === "WEBP")
    return { mime: "image/webp", ext: "webp" };
  return null;
}
export async function submitVerificationCard(
  _state: ActionState, form: FormData,
): Promise<ActionState> {
  const reader = await requireReader();
  const file = form.get("card");
  if (!file || typeof file === "string" || !("arrayBuffer" in file) ||
      file.size < 2000 || file.size > MAX_BYTES)
    return { error: "Choose a JPG, PNG or WebP image between 2 KB and 2.5 MB." };
  const { data: status, error: statusError } =
    await reader.db.rpc("student_verification_status");
  if (statusError || status?.status !== "pending")
    return { error: "Your account is not awaiting a new Student Card. Refresh your verification page." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = detectImage(bytes);
  if (!kind) return { error: "Invalid image format. Upload an actual JPG, PNG or WebP image." };
  const path = `${reader.user.id}/${crypto.randomUUID()}.${kind.ext}`;
  const { error: uploadError } = await reader.db.storage
    .from("student-cards")
    .upload(path, bytes, { contentType: kind.mime, cacheControl: "0", upsert: false });
  if (uploadError)
    return { error: "Card upload failed. Please try again with a smaller image." };
  const { error: recordError } = await reader.db.rpc("submit_student_card", {
    p_path: path, p_mime: kind.mime,
  });
  if (recordError) {
    await reader.db.storage.from("student-cards").remove([path]);
    return { error: "Could not save the verification request. Please retry." };
  }
  revalidatePath("/profile/verification");
  return { success: "Student Card submitted for admin review. Your 72-hour provisional deadline remains in effect until approved." };
}
