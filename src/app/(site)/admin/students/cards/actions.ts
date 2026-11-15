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


type ReviewedEvidence = {
  decision: "approved" | "rejected";
  evidence_path: string;
  image_available: boolean;
};

/** Deletes only already-reviewed images, never active pending submissions. */
export async function deleteAllReviewedCardImages(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  if (form.get("confirm") !== "reviewed-only")
    return { error: "Cleanup confirmation missing." };

  const db = await createClient();
  const eligible = new Set<string>();
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await db.rpc("admin_retained_student_cards", {
      p_page: page,
    });
    if (error || !Array.isArray(data))
      return { error: "Unable to enumerate reviewed cards. Nothing was deleted." };

    const records = data as ReviewedEvidence[];
    for (const row of records.slice(0, 20)) {
      if (row.image_available &&
          ["approved", "rejected"].includes(row.decision) &&
          typeof row.evidence_path === "string" &&
          /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(row.evidence_path)) {
        eligible.add(row.evidence_path);
      }
    }
    if (records.length <= 20) break;
    if (page === 50)
      return { error: "Reviewed-card archive too large for one cleanup. No files were deleted." };
  }

  if (!eligible.size) return { success: "No reviewed Student Card images remain in Storage." };

  const paths = [...eligible];
  let deleted = 0;
  for (let start = 0; start < paths.length; start += 50) {
    const chunk = paths.slice(start, start + 50);
    const { error } = await db.storage.from("student-cards").remove(chunk);
    if (error) {
      console.error("Bulk Student Card image cleanup failed after", deleted, "deletions.");
      revalidatePath("/admin/students/cards");
      return {
        error: "Cleanup stopped after up to " + deleted +
          " reviewed images. Refresh the page and retry.",
      };
    }
    deleted += chunk.length;
  }
  revalidatePath("/admin/students/cards");
  return {
    success: "Removed " + deleted +
      " reviewed Student Card images from Storage. Student IDs, verification decisions and audit history were preserved.",
  };
}
