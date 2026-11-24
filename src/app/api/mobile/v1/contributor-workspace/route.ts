import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { mobileAuthReady } from "@/lib/mobile-auth/ready";
import { boundedJson } from "@/lib/mobile-auth/bounded-json";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "Vary": "Authorization",
  "X-Content-Type-Options": "nosniff",
};
const reply = (data: object, status = 200) => NextResponse.json(data, { status, headers });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Native contributor-facing read scope: approved contributors and site admins.
 * All returned notes are restricted by contributor_id = authenticated user id.
 */
async function contributor(request: Request) {
  if (!mobileAuthReady()) return null;
  const token = /^Bearer ([A-Za-z0-9._-]{30,4096})$/.exec(
    request.headers.get("authorization") ?? "");
  const config = getSupabaseConfig();
  if (!token || !config) return null;
  const db = createSupabaseClient(config.url, config.key, {
    global: { headers: { Authorization: "Bearer " + token[1] } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: identity, error: authError } = await db.auth.getUser(token[1]);
  if (authError || !identity.user) return null;
  const { data: member, error: memberError } = await db.from("staff_members")
    .select("role").eq("user_id", identity.user.id).maybeSingle();
  // Contributors and site administrators can use the contributor workspace.
  // Every note query remains restricted to the authenticated user's own notes.
  const role = member?.role;
  if (memberError || (role !== "contributor" && role !== "admin")) return null;
  const { data: grant, error: grantError } = await db.rpc("student_reader_profile");
  if (grantError || typeof grant !== "string" || !grant) return null;
  const { data: profile, error: profileError } = await db.rpc("account_profile");
  if (profileError || !profile || profile.account_status !== "active") return null;
  return { db, user: identity.user, profile, role };
}

/** Contributor-only native dashboard, own notes, and scoped subject picker. */
export async function GET(request: Request) {
  try {
    const session = await contributor(request);
    if (!session) return reply({ error: "Approved contributor access required." }, 403);
    const { db, user, profile, role } = session;
    const [scope, notes, subjects] = await Promise.all([
      db.rpc("contributor_upload_scope"),
      db.from("notes").select("id,title,description,status,subject_id,updated_at,tags,is_sensitive")
        .eq("contributor_id", user.id).order("updated_at", { ascending: false }).limit(500),
      db.from("subjects").select("id,name,code,department_id,semester")
        .order("name").limit(1000),
    ]);
    if (scope.error || notes.error || subjects.error)
      return reply({ error: "Workspace temporarily unavailable." }, 503);
    const eligible = scope.data?.eligible === true;
    const available = !eligible ? [] : scope.data.admin === true
      ? (subjects.data ?? [])
      : (subjects.data ?? []).filter(s =>
          s.department_id === scope.data.department_id &&
          s.semester === scope.data.semester);
    const own = notes.data ?? [];
    return reply({
      profile: {
        student_name: profile.student_name,
        student_id: profile.student_id,
        department: profile.department,
        avatar_version: profile.avatar_version ?? null,
      },
      upload_scope: {
        eligible,
        role,
        department: typeof scope.data?.department === "string" ? scope.data.department : "",
        semester: Number.isInteger(scope.data?.semester) ? scope.data.semester : null,
      },
      subjects: available,
      notes: own,
      counts: {
        total: own.length,
        drafts: own.filter(n => n.status === "draft").length,
        published: own.filter(n => n.status === "published").length,
      },
    });
  } catch {
    return reply({ error: "Workspace temporarily unavailable." }, 503);
  }
}


/** Create an own private draft using existing constrained DB RPC and RLS. */
export async function POST(request: Request) {
  try {
    const data = await boundedJson(request, 4096);
    if (!data) return reply({ error: "Invalid draft request." }, 400);
    const title = typeof data.title === "string" ? data.title.trim() : "";
    const description = typeof data.description === "string" ? data.description.trim() : "";
    const sensitive = data.is_sensitive === true;
    const subjectId = typeof data.subject_id === "string" ? data.subject_id : "";
    if (!UUID.test(subjectId) || title.length < 3 || title.length > 150 ||
        description.length > 2000 || (description.length > 0 && description.length < 3))
      return reply({ error: "Check title, description and subject." }, 400);

    const auth = await contributor(request);
    if (!auth) return reply({ error: "Contributor access required." }, 403);
    const { db } = auth;
    const { data: scope, error: scopeError } = await db.rpc("contributor_upload_scope");
    if (scopeError || scope?.eligible !== true)
      return reply({ error: "Contributor scope unavailable." }, 403);
    let subjects = db.from("subjects").select("id").eq("id", subjectId);
    if (scope.admin !== true) {
      subjects = subjects.eq("department_id", scope.department_id)
        .eq("semester", scope.semester);
    }
    const { data: subject, error: subjectError } = await subjects.maybeSingle();
    if (subjectError || !subject)
      return reply({ error: "Subject outside approved scope." }, 403);

    // This RPC enforces note ownership and the contributor's assigned scope.
    const { data: noteId, error } = await db.rpc("create_note_draft", {
      p_subject_id: subjectId,
      p_title: title,
      p_description: description || title,
      p_tags: [],
      p_contributor_name: "",
      p_lecturer_names: [],
    });
    if (error || typeof noteId !== "string" || !UUID.test(noteId))
      return reply({ error: "Could not create private draft." }, 503);
    if (sensitive) {
      const { data: saved, error: accessError } = await db.from("notes")
        .update({ is_sensitive: true }).eq("id", noteId)
        .eq("status", "draft").eq("contributor_id", auth.user.id)
        .select("id").maybeSingle();
      if (accessError || !saved)
        return reply({ ok: true, id: noteId,
          warning: "Draft created but verified-student access preference was not applied. Review access before publishing." }, 201);
    }
    return reply({ ok: true, id: noteId }, 201);
  } catch {
    return reply({ error: "Draft creation unavailable." }, 503);
  }
}
