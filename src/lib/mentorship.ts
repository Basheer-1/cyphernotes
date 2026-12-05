import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type View = "student" | "mentor" | "admin";
type Slot = { id: string; topic: string; starts_at: string; venue: string; mentor: string };
export type Dashboard = {
  slots: Slot[];
  sessions: (Slot & { status: "confirmed" | "completed" | "cancelled"; student?: string })[];
  mentors: { id: string; name: string }[];
};
export const topics = ["Programming", "Career guidance"];

export async function mentorshipDashboard(db: SupabaseClient, view: View) {
  const { data, error } = await db.rpc("mentorship_dashboard", { p_view: view });
  if (error?.code === "42501") return null;
  if (error || !data) throw new Error("Could not load mentorship.");
  return { ...(data as Dashboard), now: Date.now() };
}

export async function updateMentorship(db: SupabaseClient, input: Record<string, unknown>) {
  const { data, error } = await db.rpc("mentorship_change", input);
  if (error?.code === "42501") return { ok: false, forbidden: true };
  if (error) throw new Error("Could not update mentorship.");
  return { ok: data === true, forbidden: false };
}
