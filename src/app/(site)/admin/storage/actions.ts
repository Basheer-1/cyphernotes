"use server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/staff";
import { invokeNoteMedia } from "@/lib/media/staff-storage";
import { UUID } from "@/lib/notes/validation";
import type { ActionState } from "@/components/staff/action-form";

export async function copyNoteToR2(_state: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const db = await createClient();
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return { error: "Invalid note." };
  try {
    const result = await invokeNoteMedia(db, { op: "copy-to-r2", id });
    return { success: `Verified ${result.verifiedObjects} copied files. Supabase originals were preserved. Provider has not been switched.` };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Copy failed; Supabase remains primary." };
  }
}
