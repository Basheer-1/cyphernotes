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
    // Independently count database-referenced objects before copying.
    const [pageCount, original] = await Promise.all([
      db.from("note_pages").select("id", { count: "exact", head: true }).eq("note_id", id),
      db.from("note_files").select("object_path").eq("note_id", id).maybeSingle(),
    ]);
    if (pageCount.error || original.error || !original.data?.object_path ||
        pageCount.count === null)
      return { error: "Cannot verify source inventory. No R2 copy was started." };
    const expected = 1 + pageCount.count;
    const result = await invokeNoteMedia(db, { op: "copy-to-r2", id });
    if (!result?.sourcePreserved || result.verifiedObjects !== expected)
      return { error: "Copy inventory mismatch: expected " + expected + " files. Keep Supabase primary and inspect this note." };
    return { success: "PASS: SHA-256 verified " + result.verifiedObjects + "/" + expected +
      " R2 objects. Supabase originals preserved. Provider remains Supabase." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Copy failed; Supabase remains primary." };
  }
}
