"use server";
import { revalidatePath } from "next/cache";
import { getOwnedNote } from "@/lib/notes/data";
import { UUID } from "@/lib/notes/validation";
import { MAX_PAGES, MAX_PAGE_BYTES } from "@/lib/media/limits";
import { invokeNoteMedia } from "@/lib/media/staff-storage";
import type { UploadTicket } from "../../../../../supabase/functions/note-media/storage";
import type { ActionState } from "@/components/staff/action-form";
export async function originalForConversion(id: string) {
  const { db, note } = await getOwnedNote(id);
  if (note.status !== "draft")
    return { ok: false, error: "Unpublish the note first." } as const;
  try {
    const data = await invokeNoteMedia(db, { op: "original", id });
    return { ok: true, url: data.url as string } as const;
  } catch { return { ok: false, error: "Original PDF unavailable." } as const; }
}
export async function beginRender(id: string, count: number, sha: string) {
  const { db, note } = await getOwnedNote(id);
  if (
    note.status !== "draft" ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > MAX_PAGES ||
    !/^[a-f0-9]{64}$/.test(sha)
  )
    return { ok: false, error: "Invalid conversion details." } as const;
  const { data, error } = await db.rpc("begin_note_render", {
    p_note_id: id,
    p_page_count: count,
    p_sha256: sha,
  });
  if (error || typeof data !== "string" || !UUID.test(data))
    return {
      ok: false,
      error: "Reset the existing conversion before retrying.",
    } as const;
  // Keep the running browser converter mounted until it refreshes after completion.
  return { ok: true, renderId: data } as const;
}
export async function pageUploadTicket(
  id: string,
  renderId: string,
  page: number,
  bytes: number,
) {
  const { db, note } = await getOwnedNote(id);
  if (
    note.status !== "draft" ||
    !UUID.test(renderId) ||
    !Number.isInteger(page) ||
    page < 1 ||
    page > MAX_PAGES || !Number.isInteger(bytes) || bytes < 1 || bytes > MAX_PAGE_BYTES
  )
    return { ok: false, error: "Invalid upload." } as const;
  const { data: render } = await db
    .from("note_renders")
    .select("id,page_count,state")
    .eq("id", renderId)
    .eq("note_id", id)
    .maybeSingle();
  if (!render || render.state !== "uploading" || page > render.page_count)
    return { ok: false, error: "Conversion is no longer editable." } as const;
  try {
    const ticket = await invokeNoteMedia(db, { op: "upload-page", id, renderId, page, bytes }) as UploadTicket;
    return { ok: true, ticket } as const;
  } catch { return { ok: false, error: "Unable to prepare page upload." } as const; }
}
export async function mediaOperation(
  id: string,
  op: "finalize" | "reset" | "publish" | "unpublish",
  renderId?: string,
): Promise<ActionState> {
  const { db, staff } = await getOwnedNote(id);
  if (!["finalize", "reset", "publish", "unpublish"].includes(op))
    return { error: "Invalid operation." };
  if (["publish", "unpublish"].includes(op) && staff.role !== "admin")
    return { error: "Administrator access required." };
  const { data, error } = await db.functions.invoke("note-media", {
    body: { op, id, renderId },
  });
  if (error && "context" in error && error.context instanceof Response) {
    const detail = await error.context.json().catch(() => null);
    if (typeof detail?.error === "string")
      return { error: detail.error.slice(0, 200) };
  }
  if (error || !data?.ok)
    return {
      error:
        data?.error ??
        "Unable to finish. Refresh and retry; interrupted conversions can be reset after five minutes.",
    };
  revalidatePath(`/staff/notes/${id}`);
  revalidatePath("/staff");
  revalidatePath("/admin");
  revalidatePath(`/notes/${id}`);
  return {
    success:
      op === "publish"
        ? "Note published."
        : op === "unpublish"
          ? "Note returned to draft."
          : op === "reset"
            ? "Converted pages removed."
            : "All pages verified. Ready for administrator review.",
  };
}
export async function manageMedia(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  const id = String(form.get("id") ?? ""),
    op = String(form.get("op") ?? "");
  if (!["reset", "publish", "unpublish"].includes(op))
    return { error: "Invalid operation." };
  if (op === "publish" && form.get("reviewed") !== "on")
    return { error: "Review the converted pages before publishing." };
  return mediaOperation(
    id,
    op as "reset" | "publish" | "unpublish",
    String(form.get("render_id") ?? ""),
  );
}

