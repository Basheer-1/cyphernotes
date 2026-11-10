"use server";

import { revalidatePath } from "next/cache";
import { requireReader } from "@/lib/students/access";
import { UUID } from "@/lib/notes/validation";

export async function setLibraryFlag(form: FormData) {
  const reader = await requireReader();
  const noteId = form.get("note_id");
  const flag = form.get("flag");
  const value = form.get("value");
  if (
    typeof noteId !== "string" ||
    !UUID.test(noteId) ||
    (flag !== "saved" && flag !== "completed") ||
    (value !== "true" && value !== "false")
  ) throw new Error("Invalid library action.");
  const { error } = await reader.db.rpc("set_note_library_flag", {
    p_note_id: noteId,
    p_flag: flag,
    p_value: value === "true",
  });
  if (error) throw new Error("Could not update your library. Please try again.");
  revalidatePath("/profile/library");
  revalidatePath(`/notes/${noteId}`);
}
