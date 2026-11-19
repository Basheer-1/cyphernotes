"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin, requireContentAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import {
  field,
  UUID,
  readDepartment,
  readSubject,
  readLecturerNames,
} from "@/lib/notes/validation";
import type { ActionState } from "@/components/staff/action-form";

const normalized = (value: string) => value.trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
const duplicateError = (error: { code?: string } | null, message: string) => {
  if (error?.code === "23505") return message;
  if (error?.code === "23503") return "The selected course or department no longer exists. Refresh and try again.";
  if (error?.code === "23514") return "A course field failed validation. Check its code, semester and lecturer names.";
  if (error?.code === "42501") return "The catalogue database rejected your permissions. Contact an administrator with this error code: 42501.";
  return "Could not save the catalogue entry. Please retry. If this continues, report the error code to an admin.";
};
const auditWriteError = (operation: string, error: { code?: string; message?: string } | null) => {
  if (error) console.error("Catalogue write failed", { operation, code: error.code ?? "unknown" });
};

/** Lecturer identity is per offering, not globally unique across departments. */
function duplicateLecturerMessage(names: string[]): string | null {
  const seen = new Set<string>();
  for (const name of names) {
    const key = normalized(name);
    if (seen.has(key)) return `Lecturer "${name}" is already listed for this offering. Enter each lecturer only once.`;
    seen.add(key);
  }
  return null;
}

export async function saveDepartment(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireContentAdmin();
  const input = readDepartment(form),
    id = field(form, "id");
  if (!input || (id && !UUID.test(id)))
    return {
      error: "Enter a name and a lowercase slug, such as computer-science.",
    };
  const db = await createClient();
  const { data: existingDepartments, error: checkError } = await db.from("departments")
    .select("id,name,slug");
  if (checkError) return { error: "Could not verify existing departments. No changes saved." };
  const conflict = (existingDepartments ?? []).find(d => d.id !== id &&
    (normalized(d.name) === normalized(input.name) || normalized(d.slug) === normalized(input.slug)));
  if (conflict) return { error: `Department already exists: "${conflict.name}". Use Edit instead of adding another entry.` };
  const result = id
    ? await db
        .from("departments")
        .update(input)
        .eq("id", id)
        .select("id")
        .maybeSingle()
    : await db.from("departments").insert(input).select("id").single();
  if (result.error || !result.data) {
    auditWriteError("saveDepartment", result.error);
    return { error: duplicateError(result.error, "This department name or slug already exists. Use Edit instead.") };
  }
  revalidatePath("/admin/catalogue");
  revalidatePath("/staff/notes/new");
  return { success: "Department saved." };
}
export async function saveSubject(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireContentAdmin();
  const input = readSubject(form),
    id = field(form, "id");
  if (!input || (id && !UUID.test(id)))
    return {
      error:
        "Check subject, code, lecturer names, department and semester from 1 to 8.",
    };
  const rawNames = field(form, "lecturer_names").split(";").map(n => n.trim()).filter(Boolean);
  const duplicateLecturer = duplicateLecturerMessage(rawNames);
  if (duplicateLecturer) return { error: duplicateLecturer };
  const db = await createClient();
  const { data: offerings, error: checkError } = await db.from("subjects")
    .select("id,department_id,semester,code,name");
  if (checkError) return { error: "Could not verify existing course offerings. No changes saved." };
  const sameOffering = (offerings ?? []).find(s => s.id !== id &&
    s.department_id === input.department_id && s.semester === input.semester &&
    normalized(s.code) === normalized(input.code));
  if (sameOffering) return { error: `Course ${sameOffering.code} is already available for this department in Semester ${sameOffering.semester}. Edit the existing offering instead.` };
  const { data: canonicalCourses, error: courseError } = await db.from("courses").select("id,code,name");
  if (courseError) return { error: "Could not verify existing shared courses. No changes saved." };
  const sharedMatch = (canonicalCourses ?? []).find(c =>
    normalized(c.code) === normalized(input.code) && normalized(c.name) === normalized(input.name));
  if (!id && sharedMatch) return { error: `"${sharedMatch.code} — ${sharedMatch.name}" already exists as a shared course. Use "Link existing shared course" below instead.` };
  const result = id
    ? await db
        .from("subjects")
        .update(input)
        .eq("id", id)
        .select("id")
        .maybeSingle()
    : await db.from("subjects").insert(input).select("id").single();
  if (result.error || !result.data) {
    auditWriteError("saveSubject", result.error);
    return { error: duplicateError(result.error, "This course code is already assigned in the selected department and semester.") };
  }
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
  await requireContentAdmin();
  const courseId = field(form, "course_id");
  const departmentId = field(form, "department_id");
  const semester = field(form, "semester");
  const lecturerNames = readLecturerNames(form);
  if (!UUID.test(courseId) || !UUID.test(departmentId) ||
      !/^[1-8]$/.test(semester) || !lecturerNames)
    return { error: "Select a course, department, semester and valid lecturer names." };
  const lecturerNamesRaw = field(form, "lecturer_names").split(";").map(n => n.trim()).filter(Boolean);
  const duplicateLecturer = duplicateLecturerMessage(lecturerNamesRaw);
  if (duplicateLecturer) return { error: duplicateLecturer };
  const db = await createClient();
  const { data: course, error: lookupError } = await db.from("courses")
    .select("id,code,name").eq("id", courseId).single();
  if (lookupError || !course) return { error: "Shared course not found." };
  const { data: existing, error: checkError } = await db.from("subjects")
    .select("id,code").eq("department_id", departmentId).eq("semester", Number(semester));
  if (checkError) return { error: "Could not verify department courses. Nothing was saved." };
  if ((existing ?? []).some(s => normalized(s.code) === normalized(course.code)))
    return { error: `${course.code} is already assigned to this department in Semester ${semester}. Edit that entry instead.` };
  const { error } = await db.from("subjects").insert({
    course_id: course.id,
    code: course.code,
    name: course.name,
    department_id: departmentId,
    semester: Number(semester),
    lecturer_names: lecturerNames,
  });
  if (error) {
    auditWriteError("linkSharedCourse", error);
    return { error: duplicateError(error, "This course already exists in the selected department and semester.") };
  }
  for (const path of ["/admin/catalogue", "/staff", "/browse", "/"])
    revalidatePath(path);
  return { success: "Course linked to department. Lecturer assignments are independent." };
}


/** Rename a canonical course for every linked offering atomically. */
export async function updateSharedCourse(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireContentAdmin();
  const id = field(form, "course_id");
  const code = field(form, "code");
  const name = field(form, "name");
  if (!UUID.test(id) || !code || code.length > 32 ||
      !name || name.length > 160)
    return { error: "Enter a valid shared course code and name." };
  const db = await createClient();
  const { data: courses, error: checkError } = await db.from("courses").select("id,code,name");
  if (checkError) return { error: "Could not verify existing courses. Nothing was saved." };
  if ((courses ?? []).some(c => c.id !== id && normalized(c.code) === normalized(code) && normalized(c.name) === normalized(name)))
    return { error: `This shared course already exists: ${code} — ${name}. Use the existing entry instead.` };
  const { data, error } = await db.from("courses")
    .update({ code, name }).eq("id", id).select("id").maybeSingle();
  if (error || !data) {
    auditWriteError("updateSharedCourse", error);
    return { error: duplicateError(error, "This shared course already exists, or its code conflicts with a linked department offering.") };
  }
  for (const path of ["/admin/catalogue", "/staff", "/browse", "/"])
    revalidatePath(path);
  return { success: "Shared course updated across linked departments; lecturers and notes are preserved." };
}

export async function deleteCatalogueItem(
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
