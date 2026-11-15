"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff, requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { mediaOperation } from "./media-actions";
import { getOwnedNote } from "@/lib/notes/data";
import { invokeNoteMedia } from "@/lib/media/staff-storage";
import type { UploadTicket } from "../../../../../supabase/functions/note-media/storage";
import {
  field,
  UUID,
  readNote,
  readAttribution,
  MAX_PDF_BYTES,
} from "@/lib/notes/validation";
import type { ActionState } from "@/components/staff/action-form";

function refresh(id: string) {
  revalidatePath("/staff");
  revalidatePath(`/staff/notes/${id}`);
  revalidatePath("/admin");
}
export async function createDraft(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireStaff();
  const input = readNote(form);
  if (!input)
    return {
      error:
        "Enter a title, subject, description and tags within the displayed limits.",
    };
  const db = await createClient();
  const { data: id, error } = await db.rpc("create_note_draft", {
    p_subject_id: input.subjectId,
    p_title: input.title,
    p_description: input.description,
    p_tags: input.tags,
    // Names are derived from verified identity and catalogue in the database.
    p_contributor_name: "",
    p_lecturer_names: [],
  });
  if (error || typeof id !== "string" || !UUID.test(id))
    return {
      error: "Unable to create the draft. Check the subject and try again.",
    };
  refresh(id);
  redirect(`/staff/notes/${id}`);
}
export async function updateDraft(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  const id = field(form, "id");
  const { note, db } = await getOwnedNote(id);
  const input = readNote(form);
  if (note.status !== "draft") return { error: "Only drafts can be edited." };
  if (!input)
    return { error: "Check the title, subject, description and tags." };
  const { data, error } = await db
    .from("notes")
    .update({
      title: input.title,
      description: input.description,
      tags: input.tags,
      subject_id: input.subjectId,
    })
    .eq("id", id)
    .eq("status", "draft")
    .select("id")
    .maybeSingle();
  if (error || !data)
    return {
      error: "Unable to save. Your access or the note status may have changed.",
    };
  refresh(id);
  return { success: "Draft saved." };
}
export async function prepareUpload(id: string, bytes: number) {
  const { db, note } = await getOwnedNote(id);
  if (note.status !== "draft" || !Number.isInteger(bytes) || bytes < 20 || bytes > MAX_PDF_BYTES)
    return { ok: false, error: "Choose a valid PDF no larger than 20 MiB." } as const;
  try {
    const ticket = await invokeNoteMedia(db, { op: "upload-original", id, bytes }) as UploadTicket;
    return { ok: true, ticket } as const;
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Unable to prepare upload." } as const;
  }
}
export async function completeUpload(id: string): Promise<ActionState> {
  const { db, note } = await getOwnedNote(id);
  if (note.status !== "draft") return { error: "This note is no longer a draft." };
  try {
    await invokeNoteMedia(db, { op: "verify-original", id });
    refresh(id);
    return { success: "PDF uploaded and its format checked. This note remains a private draft." };
  } catch (error) {
    refresh(id);
    return { error: error instanceof Error ? error.message : "Upload could not be verified." };
  }
}
export async function removePdf(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  const id = field(form, "id");
  const { db, note } = await getOwnedNote(id);
  if (note.status !== "draft")
    return { error: "Only draft files can be removed." };
  const reset = await mediaOperation(id, "reset");
  if (reset.error) return reset;
  try { await invokeNoteMedia(db, { op: "remove-original", id }); }
  catch { return { error: "Unable to remove the PDF. Please retry." }; }
  refresh(id);
  return { success: "PDF removed. You can upload a replacement." };
}
export async function deleteDraft(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  const id = field(form, "id");
  const { db, note } = await getOwnedNote(id);
  if (note.status !== "draft") return { error: "Only drafts can be deleted." };
  const reset = await mediaOperation(id, "reset");
  if (reset.error) return reset;
  // Storage API first: deleting database references first can strand a physical object.
  try { await invokeNoteMedia(db, { op: "remove-original", id }); }
  catch { return { error: "Unable to remove the PDF. The draft was kept; please retry." }; }
  const { data, error } = await db
    .from("notes")
    .delete()
    .eq("id", id)
    .eq("status", "draft")
    .select("id")
    .maybeSingle();
  if (error || !data)
    return {
      error:
        "PDF removed, but the draft could not be deleted. Please refresh and retry.",
    };
  refresh(id);
  redirect("/staff");
}

/** Admins can correct published credits without unpublishing or replacing PDFs. */
export async function updatePublishedAttribution(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const id = field(form, "id");
  const input = readAttribution(form);
  if (!UUID.test(id) || !input)
    return { error: "Check the public credit names and their limits." };
  const db = await createClient();
  const { data, error } = await db
    .from("notes")
    .update({
      contributor_name: input.contributorName,
      assigned_lecturer_names: input.lecturerNames,
    })
    .eq("id", id)
    .eq("status", "published")
    .select("id")
    .maybeSingle();
  if (error || !data)
    return { error: "Unable to save credits. Check access and note status." };
  refresh(id);
  revalidatePath("/");
  revalidatePath("/browse");
  revalidatePath(`/notes/${id}`);
  return {
    success:
      "Public credits saved. Original files and ownership are unchanged.",
  };
}

