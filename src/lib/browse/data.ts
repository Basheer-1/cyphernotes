import "server-only";
import { effectiveLecturers } from "@/lib/notes/lecturers";
import { createClient } from "@/lib/supabase/server";
import { connection } from "next/server";
import type { Department, Subject } from "@/lib/catalogue/data";
import type { Filters } from "./filters";
export type PublishedNote = {
  id: string;
  is_sensitive: boolean;
  title: string;
  description: string | null;
  updated_at: string;
  subject_id: string;
  subject_name: string;
  subject_code: string;
  semester: number;
  department_id: string;
  department_name: string;
  total_count: number;
  tags: string[];
  lecturer_names: string[];
  contributor_name: string;
};
// Public published-note metadata is guarded by PostgreSQL RLS. Never shared-cache.
async function readerClient() {
  return createClient();
}
export async function getPublicCatalogue() {
  await connection();
  const client = await readerClient();
  const [departments, subjects, lecturers] = await Promise.all([
    client
      .from("departments")
      .select("id,name,slug")
      .order("name")
      .order("id")
      .limit(1000),
    client
      .from("subjects")
      .select("id,department_id,semester,name,code,lecturer_names")
      .order("name")
      .order("id")
      .limit(1000),
    client.rpc("reader_lecturers"),
  ]);
  if (departments.error || subjects.error || lecturers.error)
    throw new Error(
      "The catalogue is temporarily unavailable. Please try again later.",
    );
  return {
    departments: departments.data as Department[],
    subjects: subjects.data as Subject[],
    lecturers: (lecturers.data ?? []) as string[],
  };
}
export type NoteFilterFacet = {
  department_id: string;
  semester: number;
  subject_id: string;
  subject_code: string;
  subject_name: string;
  lecturer_name: string | null;
};

/** Only published notes contribute filter choices, including per-note lecturer overrides. */
export async function getNoteFilterFacets(): Promise<NoteFilterFacet[]> {
  await connection();
  const { data, error } = await (await readerClient()).rpc("reader_note_filter_facets");
  if (error) throw new Error("Unable to load published note filters.");
  return (data ?? []) as NoteFilterFacet[];
}

export async function getPublishedNotes(filters: Filters, size = 12) {
  await connection();
  const { data, error } = await (
    await readerClient()
  ).rpc("browse_published_notes", {
    p_query: filters.q,
    p_lecturer: filters.lecturer || null,
    p_department: filters.department || null,
    p_subject: filters.subject || null,
    p_semester: filters.semester ? Number(filters.semester) : null,
    p_sort: filters.sort,
    p_page: filters.page,
    p_page_size: size,
  });
  if (error)
    throw new Error(
      "Notes are temporarily unavailable. Please try again later.",
    );
  const records = (data ?? []) as PublishedNote[];
  if (!records.length) return records;
  // Public metadata remains visible. A single additional RLS-safe lookup
  // attaches the verified-only badge without changing pagination/search RPCs.
  const client = await readerClient();
  const { data: restrictions, error: restrictionError } = await client
    .from("notes").select("id,is_sensitive")
    .in("id", records.map(n => n.id));
  if (restrictionError || !restrictions)
    throw new Error("Unable to load note access labels.");
  const guarded = new Map(restrictions.map(n => [n.id, n.is_sensitive === true]));
  return records.map(n => ({
    ...n, is_sensitive: guarded.get(n.id) === true,
  }));
}

/** Catch backend outages only after leaving prerendering; never swallow Next's dynamic-render signal. */
export async function publicResult<T>(
  load: () => Promise<T>,
): Promise<T | null> {
  await connection();
  try {
    return await load();
  } catch {
    return null;
  }
}

/** Published metadata remains reader-authorized at both request and RLS layers. */
export async function getPublishedAttribution(id: string) {
  await connection();
  const { data, error } = await (
    await readerClient()
  )
    .from("notes")
    .select(
      "contributor_name,assigned_lecturer_names,subjects!inner(lecturer_names)",
    )
    .eq("id", id)
    .eq("status", "published")
    .not("active_render_id", "is", null)
    .maybeSingle();
  if (error) throw new Error("Unable to load public credits.");
  if (!data) return null;
  const subject = data.subjects as unknown as { lecturer_names: string[] };
  return {
    contributor_name: data.contributor_name,
    lecturer_names: effectiveLecturers(
      data.assigned_lecturer_names,
      subject.lecturer_names,
    ),
  };
}
