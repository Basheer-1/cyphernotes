"use server";

import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/components/staff/action-form";

/** Tests only a disposable synthetic R2 object. Supabase stays primary. */
export async function testR2Connection(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  if (form.get("confirm") !== "temporary-r2-probe")
    return { error: "Test confirmation missing." };
  const db = await createClient();
  const { data, error } = await db.functions.invoke("note-media", {
    body: { op: "r2-probe" },
  });
  if (error) {
    const context = "context" in error && error.context instanceof Response
      ? await error.context.json().catch(() => null) : null;
    return { error: typeof context?.error === "string"
      ? context.error.slice(0, 220)
      : "R2 connection test unavailable. Ensure the updated note-media function is deployed." };
  }
  if (!data?.ok || data.provider !== "supabase" ||
      !data.r2WriteReadChecksum || !data.temporaryObjectDeleted)
    return { error: typeof data?.error === "string" ? data.error.slice(0, 220) : "R2 connection test failed." };
  return { success: "R2 write, HEAD, read, SHA-256, signed-read generation and cleanup passed. Supabase remains primary. Browser CORS testing is still pending." };
}
