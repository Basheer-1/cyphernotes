import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { mobileAuthReady } from "@/lib/mobile-auth/ready";
import { invokeNoteMedia } from "@/lib/media/staff-storage";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "Vary": "Authorization",
  "X-Content-Type-Options": "nosniff",
};
const reply = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHA = /^[0-9a-f]{64}$/;
const MAX_PAGE_BYTES = 1048576;

async function authorize(request: Request, id: string) {
  if (!mobileAuthReady()) return null;
  const match = /^Bearer ([A-Za-z0-9._-]{30,4096})$/.exec(
    request.headers.get("authorization") ?? "");
  const config = getSupabaseConfig();
  if (!match || !config || !UUID.test(id)) return null;
  const db = createSupabaseClient(config.url, config.key, {
    global: { headers: { Authorization: "Bearer " + match[1] } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: identity, error: authError } = await db.auth.getUser(match[1]);
  if (authError || !identity.user) return null;
  const [member, grant, profile, note] = await Promise.all([
    db.from("staff_members").select("role")
      .eq("user_id", identity.user.id).maybeSingle(),
    db.rpc("student_reader_profile"),
    db.rpc("account_profile"),
    db.from("notes").select("id,status")
      .eq("id", id).eq("contributor_id", identity.user.id).maybeSingle(),
  ]);
  if (member.error || !["contributor", "admin"].includes(member.data?.role ?? "") ||
      grant.error || typeof grant.data !== "string" || !grant.data ||
      profile.error || profile.data?.account_status !== "active" ||
      note.error || note.data?.status !== "draft") return null;
  return db;
}

async function parseSmallJson(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return null;
  const size = Number(request.headers.get("content-length") ?? "0");
  if (!Number.isSafeInteger(size) || size < 0 || size > 2048) return null;
  const raw = await request.text();
  if (raw.length > 2048) return null;
  const data: unknown = JSON.parse(raw);
  return data && typeof data === "object" && !Array.isArray(data)
    ? data as Record<string, unknown> : null;
}

/** Dedicated contributor render broker; only the existing Edge function
 * may verify the actual objects and finalize the draft conversion. */
export async function POST(request: Request) {
  try {
    const input = await parseSmallJson(request);
    if (!input) return reply({ error: "Invalid render request." }, 400);
    const { op, id, renderId, page, bytes, sha, count } = input;
    if (typeof id !== "string" || !UUID.test(id) ||
        !["begin", "ticket", "finalize", "reset", "status", "preview"].includes(String(op)))
      return reply({ error: "Invalid render request." }, 400);

    const db = await authorize(request, id);
    if (!db) return reply({ error: "Contributor draft access required." }, 403);

    if (op === "status") {
      const { data: render, error } = await db.from("note_renders")
        .select("id,state,page_count").eq("note_id", id).maybeSingle();
      if (error) return reply({ error: "Render status unavailable." }, 503);
      return reply({
        render: render ? { id: render.id, state: render.state,
          page_count: render.page_count } : null,
      });
    }

    if (op === "preview") {
      if (!Number.isInteger(page) || (page as number) < 1 ||
          (page as number) > 60)
        return reply({ error: "Invalid preview page." }, 400);
      const manifest = await invokeNoteMedia(db, { op: "manifest", id });
      if (!Number.isInteger(manifest?.pageCount) ||
          (page as number) > manifest.pageCount)
        return reply({ error: "Preview is not ready." }, 409);
      const signed = await invokeNoteMedia(db, { op: "page", id, page });
      if (typeof signed?.url !== "string" ||
          !signed.url.startsWith("https://"))
        return reply({ error: "Page is not available." }, 503);
      return reply({ url: signed.url, expires_in: signed.expiresIn ?? 60 });
    }

    if (op === "begin") {
      if (!Number.isInteger(count) || (count as number) < 1 ||
          (count as number) > 60 || typeof sha !== "string" || !SHA.test(sha))
        return reply({ error: "Invalid PDF page count or fingerprint." }, 400);
      const { data, error } = await db.rpc("begin_note_render", {
        p_note_id: id,
        p_page_count: count,
        p_sha256: sha,
      });
      if (error || typeof data !== "string" || !UUID.test(data))
        return reply({ error: "Cannot start render. Reset an existing conversion first." }, 409);
      return reply({ ok: true, renderId: data });
    }

    if (op === "reset") {
      const result = await invokeNoteMedia(db, { op: "reset", id });
      if (result.ok !== true) return reply({ error: "Unable to reset render." }, 409);
      return reply({ ok: true });
    }

    if (typeof renderId !== "string" || !UUID.test(renderId))
      return reply({ error: "Invalid render session." }, 400);
    const { data: current, error: currentError } = await db.from("note_renders")
      .select("id,state,page_count").eq("note_id", id).maybeSingle();
    if (currentError || current?.id !== renderId)
      return reply({ error: "Render changed. Refresh the draft." }, 409);

    if (op === "ticket") {
      if (current.state !== "uploading" ||
          !Number.isInteger(page) || (page as number) < 1 ||
          (page as number) > current.page_count ||
          !Number.isInteger(bytes) || (bytes as number) < 1 ||
          (bytes as number) > MAX_PAGE_BYTES)
        return reply({ error: "Invalid page or file size." }, 400);
      const ticket = await invokeNoteMedia(db, {
        op: "upload-page", id, renderId, page, bytes,
      });
      if (ticket?.provider !== "r2" ||
          typeof ticket.url !== "string" ||
          !ticket.url.startsWith("https://") ||
          !ticket.headers || typeof ticket.headers !== "object")
        return reply({ error: "R2 page upload unavailable." }, 503);
      return reply({ ticket: { provider: "r2", url: ticket.url,
        headers: ticket.headers } });
    }

    if (op === "finalize") {
      if (current.state !== "uploading" && current.state !== "ready")
        return reply({ error: "Render is not ready to finalize." }, 409);
      const result = await invokeNoteMedia(db, { op: "finalize", id, renderId });
      if (result.ok !== true)
        return reply({ error: "Some pages were not verified." }, 409);
      return reply({ ok: true, state: "ready" });
    }

    return reply({ error: "Unsupported operation." }, 400);
  } catch {
    return reply({ error: "Render service unavailable. Reset after an interrupted upload." }, 503);
  }
}
