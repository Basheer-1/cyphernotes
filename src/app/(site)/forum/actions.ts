"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireReader } from "@/lib/students/access";
import { requireContentAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { field, UUID } from "@/lib/notes/validation";
import { validMessage, forumActions } from "@/lib/forum/validation";
import type { ActionState } from "@/components/staff/action-form";
export async function postDiscussion(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { db } = await requireReader(),
    title = field(form, "title"),
    body = field(form, "body"),
    category = field(form, "category");
  if (
    !validMessage(title, 3, 160) ||
    /[\r\n\t]/.test(title) ||
    !validMessage(body, 10, 6000) ||
    !["questions", "study", "announcements"].includes(category)
  )
    return {
      error:
        "Use a title of 3–160 characters and a message of 10–6,000 characters.",
    };
  const { data, error } = await db.rpc("forum_post", {
    p_title: title,
    p_body: body,
    p_category: category,
  });
  if (error || typeof data !== "string")
    return {
      error:
        "Unable to post. Check your forum restriction, wait ten seconds between posts, or try again after the hourly limit resets (3 discussions/hour).",
    };
  revalidatePath("/forum");
  redirect(`/forum/${data}`);
}
export async function postReply(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { db } = await requireReader(),
    thread = field(form, "thread"),
    body = field(form, "body");
  if (!UUID.test(thread) || !validMessage(body, 1, 3000))
    return { error: "Enter a reply of 1–3,000 characters." };
  const { error } = await db.rpc("forum_post", {
    p_title: "",
    p_body: body,
    p_category: "questions",
    p_thread: thread,
  });
  if (error)
    return {
      error:
        "Unable to reply. The discussion may be closed or your posting limit/restriction may apply (20 replies/hour; ten seconds between posts).",
    };
  revalidatePath("/forum");
  revalidatePath(`/forum/${thread}`);
  return { success: "Reply posted." };
}
export async function removeOwnPost(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { db } = await requireReader(),
    id = field(form, "id"),
    reply = form.get("reply") === "true";
  if (!UUID.test(id)) return { error: "Invalid post." };
  const { error } = await db.rpc("forum_remove_own", {
    p_id: id,
    p_reply: reply,
  });
  if (error)
    return {
      error:
        "This post cannot be removed. Threads with replies and locked discussions require a moderator.",
    };
  revalidatePath("/forum", "layout");
  return { success: "Post hidden." };
}
export async function moderateForum(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireContentAdmin();
  const db = await createClient(),
    action = field(form, "operation"),
    target = field(form, "target"),
    reason = field(form, "reason"),
    minutes = Number(field(form, "minutes") || 60);
  if (
    !(forumActions as readonly string[]).includes(action) ||
    (action !== "clear" && !UUID.test(target)) ||
    !validMessage(reason, 5, 500) ||
    /[\r\n\t]/.test(reason) ||
    !Number.isInteger(minutes)
  )
    return { error: "Check the action, target and reason (5–500 characters)." };
  const { error } = await db.rpc("forum_moderate", {
    p_action: action,
    p_target: target || null,
    p_reason: reason,
    p_minutes: minutes,
  });
  if (error)
    return {
      error:
        "Unable to apply this moderation action. Refresh and check the target; administrators cannot be banned here.",
    };
  revalidatePath("/forum", "layout");
  revalidatePath("/admin/forum");
  return {
    success:
      action === "clear"
        ? "Forum archived. Discussions can be restored from the archive."
        : "Moderation saved.",
  };
}
