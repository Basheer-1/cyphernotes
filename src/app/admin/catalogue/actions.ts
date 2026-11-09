"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import {
  field,
  UUID,
  readDepartment,
  readSubject,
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
