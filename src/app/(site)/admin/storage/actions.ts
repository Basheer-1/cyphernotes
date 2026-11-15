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

/** Read-only full source-vs-R2 audit. Requires admin and current Supabase provider. */
export async function auditR2Note(id: string): Promise<
  { ok: true; verifiedObjects: number } | { ok: false; error: string }
> {
  await requireAdmin();
  if (!UUID.test(id)) return { ok: false, error: "Invalid note ID." };
  try {
    const db = await createClient();
    const result = await invokeNoteMedia(db, { op: "verify-r2", id });
    if (!result?.ok || result.provider !== "supabase" ||
        !Number.isSafeInteger(result.expectedObjects) ||
        result.expectedObjects < 1 ||
        result.verifiedObjects !== result.expectedObjects)
      return { ok: false, error: "R2 checksum or inventory verification failed." };
    return { ok: true, verifiedObjects: result.verifiedObjects };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message.slice(0, 180) :
      "Verification unavailable." };
  }
}
