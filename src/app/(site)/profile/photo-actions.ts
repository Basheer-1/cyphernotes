"use server";
import { revalidatePath } from "next/cache";
import { requireReader } from "@/lib/students/access";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { MAX_AVATAR_INPUT, normalizeAvatar } from "@/lib/contributors/image";
import type { ActionState } from "@/components/staff/action-form";
async function updatePhoto(
  remove: boolean,
  form: FormData,
): Promise<ActionState> {
  const { db } = await requireReader();
  const key = process.env.STUDENT_BROKER_KEY,
    config = getSupabaseConfig();
  if (!key || key.length < 32 || !config)
    return { error: "Profile photos are temporarily unavailable." };
  let base64: string | undefined;
  if (!remove) {
    const file = form.get("photo");
    if (
      !(file instanceof File) ||
      file.size === 0 ||
      file.size > MAX_AVATAR_INPUT
    )
      return { error: "Choose a JPEG, PNG or WebP image under 2 MB." };
    try {
      base64 = (
        await normalizeAvatar(
          new Uint8Array(await file.arrayBuffer()),
          file.type,
        )
      ).toString("base64");
    } catch {
      return {
        error:
          "Unable to read this image. Use a still JPEG, PNG or WebP under 2 MB and 16 megapixels.",
      };
    }
  }
  const {
    data: { session },
  } = await db.auth.getSession();
  if (!session) return { error: "Please sign in again." };
  try {
    const response = await fetch(`${config.url}/functions/v1/avatar-media`, {
      method: "POST",
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
        "x-student-broker-key": key,
      },
      body: JSON.stringify({ op: remove ? "remove" : "upload", image: base64 }),
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok)
      return {
        error:
          response.status === 429
            ? "Too many photo changes. Please try again in an hour."
            : "Unable to save the photo. Refresh and try again.",
      };
  } catch {
    return {
      error: "Profile photos are temporarily unavailable. Please retry.",
    };
  }
  revalidatePath("/", "layout");
  return {
    success: remove ? "Profile picture removed." : "Profile picture updated.",
  };
}
export async function savePhoto(_state: ActionState, form: FormData) {
  return updatePhoto(false, form);
}
export async function removePhoto(_state: ActionState, form: FormData) {
  return updatePhoto(true, form);
}
