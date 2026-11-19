// Pure, dependency-free validation shared with the signing/security tests.
export const TTL = 60;
export const MAX_PAGES = 60;
export const MAX_PAGE_BYTES = 1024 * 1024;
export const MAX_TOTAL_BYTES = 24 * 1024 * 1024;
export const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function canRead(
  note: { status: string; contributor_id: string; is_sensitive?: boolean },
  actor: { id: string; role: string } | null,
  verifiedStudent = false,
) {
  if (note.status === "published") {
    return !note.is_sensitive || verifiedStudent;
  }
  // Drafts remain private to their contributor and admins.
  return Boolean(actor && (
    actor.role === "admin" || actor.role === "university_admin" ||
    (actor.role === "contributor" && actor.id === note.contributor_id)
  ));
}
export function webpDimensions(
  b: Uint8Array,
): { width: number; height: number } | null {
  const text = (start: number, end: number) =>
    String.fromCharCode(...b.slice(start, end));
  if (b.length < 30 || text(0, 4) !== "RIFF" || text(8, 12) !== "WEBP")
    return null;
  const u24 = (at: number) => b[at] + b[at + 1] * 256 + b[at + 2] * 65536;
  let width = 0,
    height = 0;
  if (text(12, 16) === "VP8X") {
    width = u24(24) + 1;
    height = u24(27) + 1;
  } else if (text(12, 16) === "VP8L" && b[20] === 0x2f) {
    width = 1 + b[21] + ((b[22] & 63) << 8);
    height = 1 + (b[22] >> 6) + (b[23] << 2) + ((b[24] & 15) << 10);
  } else if (
    text(12, 16) === "VP8 " &&
    b[23] === 0x9d &&
    b[24] === 1 &&
    b[25] === 0x2a
  ) {
    width = (b[26] + 256 * b[27]) & 0x3fff;
    height = (b[28] + 256 * b[29]) & 0x3fff;
  }
  return width > 0 && height > 0 && width <= 1600 && height <= 1600
    ? { width, height }
    : null;
}
