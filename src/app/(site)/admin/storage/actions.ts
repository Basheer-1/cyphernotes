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
    // The signed-in web user's RLS view is not authoritative for private
    // note_files / note_pages. Edge's service-role inventory is authoritative
    // and checked before copying each object.
    const result = await invokeNoteMedia(db, { op: "copy-to-r2", id });
    if (result?.sourcePreserved !== true ||
        !Number.isSafeInteger(result.verifiedObjects) ||
        result.verifiedObjects < 1 ||
        result.verifiedObjects !== result.expectedObjects)
      return { error: "R2 copy inventory did not match authoritative source. Keep Supabase primary." };
    return { success: "PASS: SHA-256 verified " + result.verifiedObjects +
      "/" + result.expectedObjects +
      " R2 objects. Supabase originals preserved. Provider remains Supabase." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Copy failed; Supabase remains primary." };
  }
}
