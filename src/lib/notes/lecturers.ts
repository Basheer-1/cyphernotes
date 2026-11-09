export function effectiveLecturers(
  assigned: string[] | null | undefined,
  catalogue: string[] | null | undefined,
): string[] {
  return assigned?.length ? assigned : (catalogue ?? []);
}
