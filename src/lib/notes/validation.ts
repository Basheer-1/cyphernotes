export const MAX_PDF_BYTES = 20 * 1024 * 1024;
export const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function field(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}
/** These are public editorial credits, separate from immutable account ownership. */
export function readLecturerNames(form: FormData) {
  const raw = field(form, "lecturer_names");
  if (raw.length > 610 || /[\x00-\x1f\x7f]/.test(raw)) return null;
  const names = [
    ...new Set(
      raw
        .split(";")
        .map((name) => name.trim())
        .filter(Boolean),
    ),
  ];
  return names.length <= 5 && names.every((name) => name.length <= 120)
    ? names
    : null;
}
export function readAttribution(form: FormData) {
  const contributorName = field(form, "contributor_name");
  if (contributorName.length > 120 || /[\x00-\x1f\x7f]/.test(contributorName))
    return null;
  const lecturerNames = readLecturerNames(form);
  return lecturerNames ? { contributorName, lecturerNames } : null;
}
export function readNote(form: FormData) {
  const attribution = readAttribution(form);
  if (!attribution) return null;
  const title = field(form, "title");
  const description = field(form, "description");
  const subjectId = field(form, "subject_id");
  const rawTags = field(form, "tags");
  if (rawTags.length > 270 || /[\x00-\x1f\x7f]/.test(rawTags)) return null;
  const tags = [
    ...new Set(
      rawTags
        .split(",")
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
  if (tags.length > 8 || tags.some((tag) => tag.length > 32)) return null;
  if (
    !title ||
    title.length > 200 ||
    description.length > 4000 ||
    !UUID.test(subjectId)
  )
    return null;
  return { title, description, subjectId, tags, ...attribution };
}
export function readDepartment(form: FormData) {
  const name = field(form, "name"),
    slug = field(form, "slug");
  return name &&
    name.length <= 120 &&
    /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) &&
    slug.length <= 120
    ? { name, slug }
    : null;
}
export function readSubject(form: FormData) {
  const lecturerNames = readLecturerNames(form);
  if (!lecturerNames) return null;
  const name = field(form, "name"),
    code = field(form, "code"),
    departmentId = field(form, "department_id");
  const value = field(form, "semester");
  if (
    !/^[1-8]$/.test(value) ||
    !name ||
    name.length > 160 ||
    !code ||
    code.length > 32 ||
    !UUID.test(departmentId)
  )
    return null;
  return {
    name,
    code,
    department_id: departmentId,
    semester: Number(value),
    lecturer_names: lecturerNames,
  };
}
/** A lightweight format check, not malware scanning or full PDF parsing. */
export function looksLikePdf(bytes: Uint8Array) {
  const header = new TextDecoder("ascii").decode(bytes.slice(0, 8));
  const trailer = new TextDecoder("ascii").decode(bytes.slice(-1024));
  return (
    bytes.length >= 20 &&
    bytes.length <= MAX_PDF_BYTES &&
    /^%PDF-(1\.[0-7]|2\.0)/.test(header) &&
    trailer.includes("%%EOF")
  );
}
