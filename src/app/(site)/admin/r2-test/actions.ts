"use server";

import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/components/staff/action-form";

/** Tests only a disposable synthetic R2 object. Supabase stays primary. */
export async function testR2Connection(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  if (form.get("confirm") !== "temporary-r2-probe")
    return { error: "Test confirmation missing." };
  const db = await createClient();
  const { data, error } = await db.functions.invoke("note-media", {
    body: { op: "r2-probe" },
  });
  if (error) {
    const context = "context" in error && error.context instanceof Response
      ? await error.context.json().catch(() => null) : null;
    return { error: typeof context?.error === "string"
      ? context.error.slice(0, 220)
      : "R2 connection test unavailable. Ensure the updated note-media function is deployed." };
  }
  if (!data?.ok || data.provider !== "supabase" ||
      !data.r2WriteReadChecksum || !data.temporaryObjectDeleted)
    return { error: typeof data?.error === "string" ? data.error.slice(0, 220) : "R2 connection test failed." };
  return { success: "R2 write, HEAD, read, SHA-256, signed-read generation and cleanup passed. Supabase remains primary. Browser CORS testing is still pending." };
}

/** Only admin credentials traverse the server-to-Edge boundary. Presigned
 * URLs are ephemeral and returned to this admin's browser for a real CORS test. */
type BrowserCapability = { id: string; expiry: number; proof: string };
type BrowserTicket = BrowserCapability & {
  provider: "r2"; url: string; headers: Record<string, string>;
};

async function runBrowserProbeRequest(body: Record<string, unknown>) {
  await requireAdmin();
  const db = await createClient();
  const { data, error } = await db.functions.invoke("note-media", { body });
  if (error) {
    const response = "context" in error && error.context instanceof Response
      ? await error.context.json().catch(() => null) : null;
    throw new Error(typeof response?.error === "string" ? response.error.slice(0, 220)
      : "R2 test endpoint could not be reached.");
  }
  if (!data || data.error) throw new Error(typeof data?.error === "string"
    ? data.error.slice(0, 220) : "R2 test returned no valid result.");
  return data;
}
export async function issueR2BrowserTicket(): Promise<BrowserTicket> {
  const data = await runBrowserProbeRequest({ op: "r2-browser-ticket" });
  if (data.provider !== "r2" || typeof data.url !== "string" ||
      typeof data.id !== "string" || typeof data.expiry !== "number" ||
      typeof data.proof !== "string" || typeof data.headers !== "object")
    throw new Error("R2 ticket was incomplete.");
  return { provider: "r2", url: data.url, id: data.id, expiry: data.expiry,
    proof: data.proof, headers: data.headers };
}

export async function inspectR2BrowserUpload(capability: BrowserCapability): Promise<string> {
  const data = await runBrowserProbeRequest({ op: "r2-browser-inspect", ...capability });
  if (typeof data.url !== "string" || !data.url.startsWith("https://"))
    throw new Error("Could not obtain a private read URL.");
  return data.url;
}

export async function finishR2BrowserUpload(capability: BrowserCapability) {
  const data = await runBrowserProbeRequest({ op: "r2-browser-finish", ...capability });
  return { verified: data.verified === true, deleted: data.deleted === true,
    provider: data.provider === "supabase" ? "supabase" : "unknown" };
}
