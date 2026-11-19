import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
export async function getUpdatesActor() {
  const db = await createClient();
  const { data: { user }, error } = await db.auth.getUser();
  if (error || !user) return null;
  const [staff, editor] = await Promise.all([
    db.from("staff_members").select("role").eq("user_id", user.id).maybeSingle(),
    db.from("updates_editors").select("user_id").eq("user_id", user.id).maybeSingle(),
  ]);
  if (staff.error || editor.error) return null;
  const fullAdmin = staff.data?.role === "admin";
  const admin = fullAdmin || staff.data?.role === "university_admin";
  // Match contributor eligibility: an approved Student Card plus a currently
  // valid verified student session, not merely an old role assignment.
  let verifiedEditor = false;
  if (!admin && editor.data) {
    const { data: verification, error: verificationError } =
      await db.rpc("student_verification_status");
    verifiedEditor = !verificationError && verification?.status === "verified";
  }
  const canEdit = admin || verifiedEditor;
  return { db, user, admin, fullAdmin, canEdit };
}
export async function requireUpdatesActor() {
  const actor = await getUpdatesActor();
  if (!actor) redirect("/verify");
  if (!actor.canEdit) redirect("/updates");
  return actor;
}
export async function requireUpdatesAdmin() {
  const actor = await requireUpdatesActor();
  if (!actor.admin) redirect("/updates/manage");
  return actor;
}
