import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Department, Subject } from "@/lib/catalogue/data";

export type ContributorScope =
  | { eligible: true; admin: true }
  | { eligible: true; admin: false; department_id: string; department: string; semester: number }
  | { eligible: false; reason: string; department?: string };

export async function getContributorScope(db?: SupabaseClient): Promise<ContributorScope> {
  const supabase = db ?? await createClient();
  const { data, error } = await supabase.rpc("contributor_upload_scope");
  if (error || !data || data.eligible !== true) {
    return {
      eligible: false,
      reason: typeof data?.reason === "string" ? data.reason : "unavailable",
      department: typeof data?.department === "string" ? data.department : undefined,
    };
  }
  if (data.admin === true) return { eligible: true, admin: true };
  if (typeof data.department_id !== "string" || typeof data.department !== "string" ||
      !Number.isInteger(data.semester) || data.semester < 1 || data.semester > 8)
    return { eligible: false, reason: "invalid_profile" };
  return { eligible: true, admin: false, department_id: data.department_id,
    department: data.department, semester: data.semester };
}

export function scopedCatalogue(
  scope: ContributorScope,
  departments: Department[],
  subjects: Subject[],
) {
  if (!scope.eligible) return { departments: [], subjects: [] };
  if (scope.admin) return { departments, subjects };
  return {
    departments: departments.filter(d => d.id === scope.department_id),
    subjects: subjects.filter(s => s.department_id === scope.department_id && s.semester === scope.semester),
  };
}

export function scopeHelp(scope: ContributorScope) {
  if (scope.eligible) {
    return scope.admin
      ? "Admin access: all department and semester subjects."
      : `Your verified upload scope: ${scope.department} · Semester ${scope.semester}. Only these subjects can be selected.`;
  }
  if (scope.reason === "semester_not_assigned") {
    return `Your verified department is ${scope.department ?? "recorded"}, but your semester has not been confirmed. Ask an administrator to assign your current semester before uploading.`;
  }
  if (scope.reason === "department_not_mapped") {
    return "Your verified department is not linked to the subject catalogue. Ask an administrator to correct the department record.";
  }
  return "Your verified contributor profile could not be confirmed. Please contact an administrator.";
}
