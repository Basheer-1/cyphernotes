import type { SupabaseClient } from "@supabase/supabase-js";
import { isStaffRole } from "./policy";

/** Kept separate from Next.js redirects so the trust boundary can be tested. */
export async function resolveStaff(supabase: SupabaseClient) {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return null;
  const { data: member, error: memberError } = await supabase
    .from("staff_members")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();
  if (memberError || !isStaffRole(member?.role)) return null;
  return { user, role: member.role };
}
