import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Department = { id: string; name: string; slug: string };
export type Course = { id: string; code: string; name: string };
export type Subject = {
  id: string;
  department_id: string;
  course_id: string;
  semester: number;
  name: string;
  code: string;
  lecturer_names: string[];
};
export async function getCatalogue() {
  const supabase = await createClient();
  const [departments, subjects, courses] = await Promise.all([
    supabase
      .from("departments")
      .select("id,name,slug")
      .order("name")
      .limit(1000),
    supabase
      .from("subjects")
      .select("id,department_id,course_id,semester,name,code,lecturer_names")
      .order("semester")
      .order("name")
      .limit(1000),
    supabase.from("courses").select("id,code,name").order("code").limit(1000),
  ]);
  if (departments.error || subjects.error || courses.error)
    throw new Error("Unable to load the catalogue. Please retry.");
  return {
    departments: departments.data as Department[],
    subjects: subjects.data as Subject[],
    courses: courses.data as Course[],
  };
}
