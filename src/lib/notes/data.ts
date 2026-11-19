import "server-only";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { UUID } from "./validation";

export async function getOwnedNote(id: string) {
  const staff = await requireStaff();
  if (!UUID.test(id)) notFound();
  const db = await createClient();
  let query = db
    .from("notes")
    .select(
      "id,title,description,subject_id,contributor_id,status,is_sensitive,tags,lecturer_names,assigned_lecturer_names,contributor_name",
    )
    .eq("id", id);
  // Published metadata is readable by everyone; explicitly restrict staff editing views.
  if (staff.role !== "admin" && staff.role !== "university_admin") query = query.eq("contributor_id", staff.user.id);
  const { data: note, error } = await query.maybeSingle();
  if (error) throw new Error("Unable to load this note. Please retry.");
  if (!note) notFound();
  return { staff, db, note };
}
