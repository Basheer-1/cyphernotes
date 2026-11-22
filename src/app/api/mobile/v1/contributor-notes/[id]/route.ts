import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { mobileAuthReady } from "@/lib/mobile-auth/ready";
import { invokeNoteMedia } from "@/lib/media/staff-storage";

const headers = { "Cache-Control": "private, no-store, max-age=0",
  "Vary": "Authorization", "X-Content-Type-Options": "nosniff" };
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function authorize(request: Request, id: string) {
  const match = /^Bearer ([A-Za-z0-9._-]{30,4096})$/.exec(
    request.headers.get("authorization") ?? "");
  const config = getSupabaseConfig();
  if (!mobileAuthReady() || !match || !config || !UUID.test(id)) return null;
  const db = createSupabaseClient(config.url, config.key, {
    global: { headers: { Authorization: "Bearer " + match[1] } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: identity, error: authError } = await db.auth.getUser(match[1]);
  if (authError || !identity.user) return null;
  const [member, grant, profile, note] = await Promise.all([
    db.from("staff_members").select("role").eq("user_id", identity.user.id).maybeSingle(),
    db.rpc("student_reader_profile"),
    db.rpc("account_profile"),
    db.from("notes").select("id,status,subject_id,title,description")
      .eq("id", id).eq("contributor_id", identity.user.id).maybeSingle(),
  ]);
  if (member.error || !["contributor", "admin"].includes(member.data?.role ?? "") ||
      grant.error || typeof grant.data !== "string" || !grant.data ||
      profile.error || profile.data?.account_status !== "active" ||
      note.error || !note.data) return null;
  return { db, note: note.data };
}

async function readJson(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return null;
  if (Number(request.headers.get("content-length") ?? "0") > 4096) return null;
  const body = await request.text();
  if (body.length > 4096) return null;
  const value: unknown = JSON.parse(body);
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}

/** Edit only own private draft metadata, within current verified subject scope. */
export async function PATCH(request: Request,
  context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const own = await authorize(request, id);
    if (!own) return reply({ error: "Contributor draft not available." }, 403);
    if (own.note.status !== "draft")
      return reply({ error: "Published notes are read only." }, 403);
    const input = await readJson(request);
    if (!input) return reply({ error: "Invalid request." }, 400);
    const title = typeof input.title === "string" ? input.title.trim() : "";
    const description = typeof input.description === "string" ? input.description.trim() : "";
    const subjectId = input.subject_id;
    if (title.length < 3 || title.length > 150 ||
        description.length < 3 || description.length > 2000 ||
        typeof subjectId !== "string" || !UUID.test(subjectId))
      return reply({ error: "Invalid note metadata." }, 400);
    const { db } = own;
    const { data: scope, error: scopeError } = await db.rpc("contributor_upload_scope");
    if (scopeError || scope?.eligible !== true || scope.eligible !== true)
      return reply({ error: "Upload scope unavailable." }, 403);
    let subjectQuery = db.from("subjects").select("id").eq("id", subjectId);
    if (scope.admin !== true) subjectQuery = subjectQuery
      .eq("department_id", scope.department_id)
      .eq("semester", scope.semester);
    const { data: subject, error: subjectError } = await subjectQuery.maybeSingle();
    if (subjectError || !subject)
      return reply({ error: "Subject outside your assigned semester." }, 403);
    const { data, error } = await db.from("notes").update({
      title, description, subject_id: subjectId,
    }).eq("id", id).eq("status", "draft").select("id").maybeSingle();
    if (error || !data) return reply({ error: "Draft could not be saved." }, 503);
    return reply({ ok: true });
  } catch {
    return reply({ error: "Draft could not be saved." }, 503);
  }
}

/** Delete only own drafts; storage cleanup must succeed before DB deletion. */
export async function DELETE(request: Request,
  context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const own = await authorize(request, id);
    if (!own) return reply({ error: "Contributor draft not available." }, 403);
    if (own.note.status !== "draft")
      return reply({ error: "Published notes cannot be deleted." }, 403);
    const { db } = own;
    // Reset generated pages first; preserve the draft if any cleanup fails.
    const reset = await db.functions.invoke("note-media", { body: { op: "reset", id } });
    if (reset.error || reset.data?.ok !== true)
      return reply({ error: "Draft media could not be cleaned. Draft preserved." }, 503);
    await invokeNoteMedia(db, { op: "remove-original", id });
    const { data, error } = await db.from("notes").delete()
      .eq("id", id).eq("status", "draft").select("id").maybeSingle();
    if (error || !data)
      return reply({ error: "Draft could not be deleted; check its status." }, 503);
    return reply({ ok: true });
  } catch {
    return reply({ error: "Draft deletion unavailable. Draft preserved if cleanup failed." }, 503);
  }
}
