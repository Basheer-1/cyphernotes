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
    p_notes: false,
  });
  if (error) return { error: "Could not save notification settings. Please retry." };
  revalidatePath("/notifications");
  revalidatePath("/profile");
  return { success: "Notification preferences saved." };
}

export async function registerPushOnDevice(subscription: {
  endpoint: string; keys: { p256dh:string; auth:string };
}) {
  const {db}=await requireReader();
  if(!subscription || typeof subscription.endpoint!=="string" || 
     typeof subscription.keys?.p256dh!=="string" || typeof subscription.keys?.auth!=="string")
    return {ok:false,error:"Invalid browser subscription."};
  const {error}=await db.rpc("register_my_web_push",{
    p_endpoint:subscription.endpoint,p_p256dh:subscription.keys.p256dh,p_auth:subscription.keys.auth,
  });
  if(error)return {ok:false,error:"Could not enable push. Check whether this browser is already linked to another student account or has reached the five-device limit."};
  return {ok:true};
}
export async function unregisterPushOnDevice(endpoint:string) {
  const {db}=await requireReader();
  if(!endpoint || endpoint.length>1600)return {ok:false,error:"Invalid subscription."};
  const {error}=await db.rpc("unregister_my_web_push",{p_endpoint:endpoint});
  return error?{ok:false,error:"Could not disable notifications. Please retry."}:{ok:true};
}
