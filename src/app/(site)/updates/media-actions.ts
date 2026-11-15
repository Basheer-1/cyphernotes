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
  if (error || !data || data.error)
    return { ok: false, error: typeof data?.error === "string" ? data.error : "Private R2 image service unavailable" } as const;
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
