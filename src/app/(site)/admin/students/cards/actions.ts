"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/components/staff/action-form";

/** Reviewed evidence only. Metadata and student/account identity remain intact. */
export async function deleteReviewedCardImage(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const path = form.get("path");
  if (typeof path !== "string" ||
      !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(path))
    return { error: "Invalid reviewed-card path." };
  const db = await createClient();
  // Enforce that the target belongs to a recorded review, not an active
  // unreviewed submission or another private Storage object.
  const { data: authorized, error: lookupError } = await db.rpc(
    "admin_card_evidence_path",
    { p_path: path },
  );
  if (lookupError || authorized !== path)
    return { error: "Reviewed image unavailable or no longer authorized." };
  const { error: deleteError } = await db.storage.from("student-cards").remove([path]);
  if (deleteError)
    return { error: "Image removal failed. No account or review data was changed." };
  revalidatePath("/admin/students/cards");
  return { success: "Image removed from private Storage. Review history and Student ID were preserved." };
}
