export const UPDATE_CATEGORIES = [
  "academics", "exams", "admissions", "fees", "events",
  "scholarships", "campus", "opportunities", "other",
] as const;
export type UpdateCategory = (typeof UPDATE_CATEGORIES)[number];
export type UpdateStream = "campus" | "opportunities";
export const streamLabels: Record<UpdateStream,string> = { campus: "Campus Updates", opportunities: "Student Opportunities" };
export type UpdateStatus = "draft" | "published" | "archived";
export type SourceType = "university_website" | "campus_notice" | "community_report";
export const categoryLabels: Record<UpdateCategory, string> = {
  academics: "Academics", exams: "Exams & Results", admissions: "Admissions",
  fees: "Fees & Deadlines", events: "Events", scholarships: "Scholarships",
  campus: "Campus Life", opportunities: "Opportunities", other: "Other",
};
export const sourceLabels: Record<SourceType, string> = {
  university_website: "University website",
  campus_notice: "Campus notice",
  community_report: "Community report",
};
export type UniversityUpdate = {
  id: string; slug: string; title: string; summary: string; body: string;
  category: UpdateCategory; stream: UpdateStream; department_id: string | null;
  cover_path: string | null;
  source_type: SourceType; source_label: string; source_url: string | null;
  event_date: string | null; deadline_date: string | null;
  status: UpdateStatus; is_pinned: boolean;
  author_id: string; published_at: string | null; updated_at: string;
  created_at: string;
};
export const UPDATE_SELECT = "id,slug,title,summary,body,category,stream,cover_path,department_id,source_type,source_label,source_url,event_date,deadline_date,status,is_pinned,author_id,published_at,updated_at,created_at";
export const dateDisplay = (s: string | null) => s
  ? new Intl.DateTimeFormat("en-PK", { timeZone: "Asia/Karachi", year: "numeric", month: "short", day: "numeric" }).format(new Date(s))
  : "";
export function trustedSourceUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password ? u.href : null;
  } catch { return null; }
}
