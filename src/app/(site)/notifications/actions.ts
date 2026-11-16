"use server";
import { revalidatePath } from "next/cache";
import { requireReader } from "@/lib/students/access";
import type { ActionState } from "@/components/staff/action-form";

export async function readNotification(_state: ActionState, form: FormData): Promise<ActionState> {
  const { db } = await requireReader();
  const id = form.get("notification_id");
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id))
    return { error: "Invalid notification." };
  const { error } = await db.rpc("mark_member_notification_read", { p_id: id });
  if (error) return { error: "Unable to mark notification as read." };
  revalidatePath("/notifications");
  revalidatePath("/");
  return { success: "Marked as read." };
}
export async function acknowledgeApproval(id: string) {
  const { db } = await requireReader();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  const { error } = await db.rpc("mark_member_notification_read", { p_id: id });
  if (!error) {
    revalidatePath("/notifications");
    revalidatePath("/");
  }
}

export async function clearNotifications(): Promise<ActionState> {
  const { db } = await requireReader();
  const { error } = await db.rpc("clear_my_member_notifications");
  if (error) return { error: "Unable to clear your inbox. Please try again." };
  revalidatePath("/notifications");
  revalidatePath("/", "layout");
  return { success: "Your notifications inbox has been cleared." };
}


/** Only optional broadcasts can be muted. Account, security and admin
 * approval messages always remain enabled. */
export async function saveNotificationPreferences(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { db } = await requireReader();
  const { error } = await db.rpc("set_my_notification_preferences", {
    p_updates: form.get("notify_updates") === "on",
    p_notes: form.get("notify_notes") === "on",
  });
  if (error) return { error: "Could not save notification settings. Please retry." };
  revalidatePath("/notifications");
  return { success: "Notification preferences saved." };
}
