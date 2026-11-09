import "server-only";
import { createClient } from "@supabase/supabase-js";
import { connection } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import type { Department, Subject } from "@/lib/catalogue/data";
import type { Filters } from "./filters";
export type PublishedNote = {
  id: string;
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
// Always anonymous, including when a staff member visits. Never attach session cookies.
function publicClient() {
  const config = getSupabaseConfig();
  if (!config)
    throw new Error(
      "Notes are temporarily unavailable. Please try again later.",
    );
  return createClient(config.url, config.key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          cache: "no-store",
          signal: AbortSignal.timeout(30000),
        }),
    },
  });
}
export async function getPublicCatalogue() {
  await connection();
  const client = publicClient();
  const [departments, subjects] = await Promise.all([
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
  ]);
  if (departments.error || subjects.error)
    throw new Error(
      "The catalogue is temporarily unavailable. Please try again later.",
    );
  return {
    departments: departments.data as Department[],
    subjects: subjects.data as Subject[],
  };
}
export async function getPublishedNotes(filters: Filters, size = 12) {
  await connection();
  const { data, error } = await publicClient().rpc("browse_published_notes", {
    p_query: filters.q,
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
  return data as PublishedNote[];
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

/** Public-only query: session cookies never accompany published credit reads. */
export async function getPublishedAttribution(id: string) {
  await connection();
  const { data, error } = await publicClient()
    .from("notes")
    .select("contributor_name,subjects!inner(lecturer_names)")
    .eq("id", id)
    .eq("status", "published")
    .not("active_render_id", "is", null)
    .maybeSingle();
  if (error) throw new Error("Unable to load public credits.");
  if (!data) return null;
  const subject = data.subjects as unknown as { lecturer_names: string[] };
  return {
    contributor_name: data.contributor_name,
    lecturer_names: subject.lecturer_names,
  };
}
