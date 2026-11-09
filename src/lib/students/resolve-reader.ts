import type { SupabaseClient } from "@supabase/supabase-js";
import { isStaffRole } from "@/lib/auth/policy";
export async function resolveReader(db: SupabaseClient) {
  const {
    data: { user },
    error,
  } = await db.auth.getUser();
  if (error || !user) return null;
  const { data: member } = await db
    .from("staff_members")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();
  if (isStaffRole(member?.role))
    return { db, user, role: member.role, name: null as string | null };
  const { data: name, error: profileError } = await db.rpc(
    "student_reader_profile",
  );
  return !profileError && typeof name === "string" && name
    ? { db, user, role: "student" as const, name }
    : null;
}
