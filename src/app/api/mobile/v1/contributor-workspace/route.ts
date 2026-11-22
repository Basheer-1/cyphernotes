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

