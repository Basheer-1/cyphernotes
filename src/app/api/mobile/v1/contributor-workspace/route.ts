import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { mobileAuthReady } from "@/lib/mobile-auth/ready";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "Vary": "Authorization",
  "X-Content-Type-Options": "nosniff",
};
const reply = (data: object, status = 200) => NextResponse.json(data, { status, headers });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Strict native app gate. An administrator/editor cannot impersonate a contributor. */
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
  if (memberError || !["contributor", "admin"].includes(member?.role ?? "")) return null;
  const { data: grant, error: grantError } = await db.rpc("student_reader_profile");
  if (grantError || typeof grant !== "string" || !grant) return null;
  const { data: profile, error: profileError } = await db.rpc("account_profile");
  if (profileError || !profile || profile.account_status !== "active") return null;
  return { db, user: identity.user, profile };
}

/** Contributor-only native dashboard, own notes, and scoped subject picker. */
export async function GET(request: Request) {
  try {
    const session = await contributor(request);
    if (!session) return reply({ error: "Approved contributor access required." }, 403);
    const { db, user, profile } = session;
    const [scope, notes, subjects] = await Promise.all([
      db.rpc("contributor_upload_scope"),
      db.from("notes").select("id,title,description,status,subject_id,updated_at,tags")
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
        role: (await db.from("staff_members").select("role").eq("user_id", user.id).single()).data?.role ?? "contributor",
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

/** Creates a private draft only; existing database RPC enforces ownership/RLS. */
export async function POST(request: Request) {
  try {
    const session = await contributor(request);
    if (!session) return reply({ error: "Approved contributor access required." }, 403);
    const size = Number(request.headers.get("content-length") ?? 0);
    if (!request.headers.get("content-type")?.startsWith("application/json") ||
        size > 4096 || size < 0)
      return reply({ error: "Invalid draft request." }, 400);
    const raw = await request.text();
    if (raw.length > 4096) return reply({ error: "Invalid draft request." }, 400);
    const input: unknown = JSON.parse(raw);
    if (!input || typeof input !== "object" || Array.isArray(input))
      return reply({ error: "Invalid draft request." }, 400);
    const body = input as Record<string, unknown>;
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const subjectId = typeof body.subject_id === "string" ? body.subject_id : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    if (!UUID.test(subjectId) || title.length < 3 || title.length > 150 ||
        description.length < 3 || description.length > 2000)
      return reply({ error: "Check draft title, subject and description." }, 400);
    const { db } = session;
    const { data: scope, error: scopeError } = await db.rpc("contributor_upload_scope");
    if (scopeError || scope?.eligible !== true)
      return reply({ error: "Contributor upload permissions unavailable." }, 403);
    let subjectQuery = db.from("subjects").select("id").eq("id", subjectId);
    if (scope.admin !== true) subjectQuery = subjectQuery
      .eq("department_id", scope.department_id).eq("semester", scope.semester);
    const { data: subject, error: subjectError } = await subjectQuery.maybeSingle();
    if (subjectError || !subject)
      return reply({ error: "Choose a subject in your assigned semester." }, 403);
    const { data: noteId, error } = await db.rpc("create_note_draft", {
      p_subject_id: subjectId,
      p_title: title,
      p_description: description,
      p_tags: [],
      p_contributor_name: "",
      p_lecturer_names: [],
    });
    if (error || typeof noteId !== "string" || !UUID.test(noteId))
      return reply({ error: "Could not create a private draft." }, 503);
    return reply({ ok: true, id: noteId }, 201);
  } catch {
    return reply({ error: "Could not create draft." }, 503);
  }
}
