export type SearchParams = Record<string, string | string[] | undefined>;
export type Filters = {
  q: string;
  department: string;
  subject: string;
  semester: string;
  lecturer: string;
  sort: "recent" | "title" | "relevance" | "course";
  page: number;
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function parseFilters(params: SearchParams): {
  filters: Filters;
  error: string | null;
} {
  const filters: Filters = {
    q: "",
    department: "",
    subject: "",
    semester: "",
    lecturer: "",
    sort: "course",
    page: 1,
  };
  let error: string | null = null;
  for (const key of [
    "q",
    "department",
    "subject",
    "semester",
    "lecturer",
    "sort",
    "page",
  ] as const) {
    const value = params[key];
    if (Array.isArray(value)) {
      error = "Each filter must have one value.";
      continue;
    }
    if (!value) continue;
    if (key === "q") {
      if (value.length > 100 || /[\x00-\x1f\x7f]/.test(value))
        error =
          "Search must be at most 100 characters without control characters.";
      else filters.q = value.trim();
    } else if (key === "department" || key === "subject") {
      if (!uuid.test(value)) error = "Choose a valid department or subject.";
      else filters[key] = value;
    } else if (key === "lecturer") {
      if (value.length > 120 || /[\x00-\x1f\x7f]/.test(value))
        error = "Choose a valid lecturer.";
      else filters.lecturer = value.trim();
    } else if (key === "semester") {
      if (!/^[1-8]$/.test(value)) error = "Choose a semester from 1 to 8.";
      else filters.semester = value;
    } else if (key === "sort") {
      if (value !== "recent" && value !== "title" && value !== "relevance" && value !== "course")
        error = "Choose a valid sort order.";
      else filters.sort = value;
    } else {
      if (!/^[1-9]\d{0,3}$/.test(value))
        error = "Choose a page from 1 to 9999.";
      else filters.page = Number(value);
    }
  }
  return { filters, error };
}
export function browseUrl(filters: Filters, page = 1) {
  const params = new URLSearchParams();
  for (const key of [
    "q",
    "department",
    "subject",
    "semester",
    "lecturer",
  ] as const)
    if (filters[key]) params.set(key, filters[key]);
  if (filters.sort !== "course") params.set("sort", filters.sort);
  if (page > 1) params.set("page", String(page));
  return "/browse" + (params.size ? `?${params}` : "");
}
