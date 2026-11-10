export type ForumStatus = {
  can_post: boolean;
  is_admin: boolean;
  restriction: { until: string | null; reason: string } | null;
};
export type Thread = {
  id: string;
  title: string;
  body?: string;
  preview?: string;
  category: string;
  author_name: string;
  author_profile_id: string;
  avatar_version: string | null;
  pinned: boolean;
  locked: boolean;
  hidden: boolean;
  created_at: string;
  replies?: number;
  own?: boolean;
};
export type Reply = {
  id: string;
  body: string;
  author_name: string;
  author_profile_id: string;
  avatar_version: string | null;
  created_at: string;
  hidden: boolean;
  own: boolean;
};
export type ForumEvent = { action: string; reason: string; created_at: string };
export const forumCategories = [
  ["questions", "Questions"],
  ["study", "Study discussions"],
  ["announcements", "Announcements"],
] as const;
export function forumDate(s: string) {
  return new Date(s).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Karachi",
  });
}
