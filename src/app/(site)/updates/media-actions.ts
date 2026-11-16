"use server";
import { revalidatePath } from "next/cache";
import { requireUpdatesActor } from "@/lib/updates/auth";
import { UUID } from "@/lib/notes/validation";

async function invoke(id: string, body: Record<string, unknown>) {
  if (!UUID.test(id)) return { ok: false, error: "Invalid update ID" } as const;
  const actor = await requireUpdatesActor();
  const { data, error } = await actor.db.functions.invoke("updates-media", {
    body: { ...body, id },
  });
  if (error || !data || data.error) {
    // Non-2xx Supabase Functions errors still include useful JSON in context.
    // Do not hide 409/403 as a generic "service unavailable" message.
    let serverMessage: unknown = data?.error;
    if (!serverMessage && error && "context" in error && error.context instanceof Response) {
      const context = await error.context.json().catch(() => null);
      serverMessage = context?.error;
    }
    const safeMessage = typeof serverMessage === "string" && serverMessage.length <= 240
      ? serverMessage : "Image upload could not finish. Refresh and try again.";
    return { ok: false, error: safeMessage } as const;
  }
  return { ok: true, data } as const;
}
export async function prepareUpdateCover(id: string, bytes: number) {
  if (!Number.isInteger(bytes) || bytes < 50 || bytes > 3145728)
    return { ok: false, error: "Image must be under 3 MiB." } as const;
  return invoke(id, { op: "ticket", bytes });
}
export async function finishUpdateCover(id: string, path: string) {
  if (path.length > 180 || !/^updates\/[a-f\d-]+\/[a-f\d-]+[.]webp$/i.test(path))
    return { ok: false, error: "Invalid media path" } as const;
  const result = await invoke(id, { op: "finalize", path });
  if (result.ok) {
    revalidatePath("/updates/manage");
    revalidatePath("/updates");
  }
  return result;
}
export async function detachUpdateCover(id: string) {
  const result = await invoke(id, { op: "remove" });
  if (result.ok) revalidatePath("/updates/manage");
  return result;
}
