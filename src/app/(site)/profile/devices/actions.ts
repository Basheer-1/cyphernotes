"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type DeviceActionState = { error?: string; success?: string };
export async function removeDevice(_state: DeviceActionState, form: FormData): Promise<DeviceActionState> {
  const sessionId = form.get("session_id");
  if (typeof sessionId !== "string" || !/^[0-9a-f-]{36}$/i.test(sessionId))
    return { error: "Select a valid session." };
  const db = await createClient();
  const { data: removed, error } = await db.rpc("remove_my_device", { p_session_id: sessionId });
  if (error || removed !== true) return { error: "Device could not be removed. Refresh and retry." };
  revalidatePath("/profile");
  return { success: "Device signed out. It can no longer use this session." };
}
export async function renameDevice(_state: DeviceActionState, form: FormData): Promise<DeviceActionState> {
  const sessionId = form.get("session_id");
  const nickname = form.get("nickname");
  if (typeof sessionId !== "string" || !/^[0-9a-f-]{36}$/i.test(sessionId)
     || typeof nickname !== "string" || nickname.trim().length < 2 || nickname.trim().length > 60)
    return { error: "Enter a device name (2–60 characters)." };
  const db = await createClient();
  const { data: saved, error } = await db.rpc("rename_my_device", {
    p_session_id: sessionId, p_nickname: nickname.trim(),
  });
  if (error || saved !== true) return { error: "Unable to rename this device." };
  revalidatePath("/profile");
  return { success: "Device renamed." };
}
