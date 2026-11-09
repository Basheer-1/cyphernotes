"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { UUID, field } from "@/lib/notes/validation";
import type { ActionState } from "@/components/staff/action-form";
export async function manageMessage(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const id = field(form, "id"),
    operation = field(form, "operation");
  if (!UUID.test(id) || !["read", "unread", "delete"].includes(operation))
    return { error: "Choose a valid message and action." };
  const db = await createClient();
  const query =
    operation === "delete"
      ? db.from("contact_messages").delete()
      : db.from("contact_messages").update({
          read_at: operation === "read" ? new Date().toISOString() : null,
        });
  const { data, error } = await query.eq("id", id).select("id").maybeSingle();
  if (error || !data)
    return {
      error:
        "This message could not be updated. Your access or the message may have changed.",
    };
  revalidatePath("/admin/messages");
  return {
    success:
      operation === "delete"
        ? "Message permanently deleted."
        : operation === "read"
          ? "Message marked as read."
          : "Message marked as unread.",
  };
}
