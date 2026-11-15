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
  const admin = staff.data?.role === "admin";
  const canEdit = admin || Boolean(editor.data);
  return { db, user, admin, canEdit };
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
