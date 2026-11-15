"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import {
  field,
  UUID,
  readDepartment,
  readSubject,\n  readLecturerNames,
} from "@/lib/notes/validation";
import type { ActionState } from "@/components/staff/action-form";

export async function saveDepartment(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const input = readDepartment(form),
    id = field(form, "id");
  if (!input || (id && !UUID.test(id)))
    return {
      error: "Enter a name and a lowercase slug, such as computer-science.",
    };
  const db = await createClient();
  const result = id
    ? await db
        .from("departments")
        .update(input)
        .eq("id", id)
        .select("id")
        .maybeSingle()
    : await db.from("departments").insert(input).select("id").single();
  if (result.error || !result.data)
    return {
      error:
        "Unable to save. Check for a duplicate name or slug and try again.",
    };
  revalidatePath("/admin/catalogue");
  revalidatePath("/staff/notes/new");
  return { success: "Department saved." };
}
export async function saveSubject(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const input = readSubject(form),
    id = field(form, "id");
  if (!input || (id && !UUID.test(id)))
    return {
      error:
        "Check subject, code, lecturer names, department and semester from 1 to 8.",
    };
  const db = await createClient();
  const result = id
    ? await db
        .from("subjects")
        .update(input)
        .eq("id", id)
        .select("id")
        .maybeSingle()
    : await db.from("subjects").insert(input).select("id").single();
  if (result.error || !result.data)
    return {
      error:
        "Unable to save. Check the department and duplicate subject codes.",
    };
  revalidatePath("/admin/catalogue");
  revalidatePath("/staff");
  revalidatePath("/");
  revalidatePath("/browse");
  revalidatePath("/notes/[id]", "page");
  revalidatePath("/staff/notes/[id]/preview", "page");
  return { success: "Subject saved." };
}

/**
 * Link an existing canonical course to another department/semester.
 * The database trigger copies canonical code/name; lecturers remain local to
 * the department offering, and existing notes are never moved or merged.
 */
export async function linkSharedCourse(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const courseId = field(form, "course_id");
  const departmentId = field(form, "department_id");
  const semester = field(form, "semester");
  const lecturerNames = readLecturerNames(form);
  if (!UUID.test(courseId) || !UUID.test(departmentId) ||
      !/^[1-8]$/.test(semester) || !lecturerNames)
    return { error: "Select a course, department, semester and valid lecturer names." };
  const db = await createClient();
  const { data: course, error: lookupError } = await db.from("courses")
    .select("id,code,name").eq("id", courseId).single();
  if (lookupError || !course) return { error: "Shared course not found." };
  const { error } = await db.from("subjects").insert({
    course_id: course.id,
    code: course.code,
    name: course.name,
    department_id: departmentId,
    semester: Number(semester),
    lecturer_names: lecturerNames,
  });
  if (error) return { error: "Could not link course. Check whether this department and semester already offer the course." };
  for (const path of ["/admin/catalogue", "/staff", "/browse", "/"])
    revalidatePath(path);
  return { success: "Course linked to department. Lecturer assignments are independent." };
}
\n
/** Rename a canonical course for every linked offering atomically. */
export async function updateSharedCourse(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const id = field(form, "course_id");
  const code = field(form, "code");
  const name = field(form, "name");
  if (!UUID.test(id) || !code || code.length > 32 ||
      !name || name.length > 160)
    return { error: "Enter a valid shared course code and name." };
  const db = await createClient();
  const { data, error } = await db.from("courses")
    .update({ code, name }).eq("id", id).select("id").maybeSingle();
  if (error || !data) return { error: "Unable to update shared course. Check for duplicate codes or conflicting department offerings." };
  for (const path of ["/admin/catalogue", "/staff", "/browse", "/"])
    revalidatePath(path);
  return { success: "Shared course updated across linked departments; lecturers and notes are preserved." };
}
\nexport async function deleteCatalogueItem(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const id = field(form, "id"),
    table = field(form, "table");
  if (!UUID.test(id) || !["departments", "subjects"].includes(table))
    return { error: "Invalid catalogue item." };
  const db = await createClient();
  const { data, error } = await db
    .from(table)
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error || !data)
    return {
      error:
        "Unable to remove this item. First remove any subjects or notes that use it.",
    };
  revalidatePath("/admin/catalogue");
  revalidatePath("/staff");
  return { success: "Catalogue item removed." };
}
