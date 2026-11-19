import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { resolveStaff } from "./resolve-staff";

export async function getStaff() {
  if (!getSupabaseConfig()) return null;
  const supabase = await createClient();
  return resolveStaff(supabase);
}

export async function requireStaff() {
  const staff = await getStaff();
  if (!staff) redirect("/login");
  return staff;
}

export async function requireContentAdmin() {
  const staff = await requireStaff();
  if (staff.role !== "admin" && staff.role !== "university_admin") redirect("/staff");
  return staff;
}

export async function requireAdmin() {
  const staff = await requireStaff();
  if (staff.role !== "admin") redirect("/staff");
  return staff;
}
