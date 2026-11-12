/** Select only enabled methods returned by the server's public read-only RPC. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function resolveSupportMethodId(
  methods: unknown,
  submitted: FormDataEntryValue | null,
): string | null {
  if (!Array.isArray(methods)) return null;
  const ids: string[] = methods
    .map((method: { id?: unknown }) => method?.id)
    .filter((value: unknown): value is string =>
      typeof value === "string" && UUID.test(value));
  if (ids.length === 1) return ids[0];
  if (typeof submitted === "string" && ids.includes(submitted)) return submitted;
  return null;
}
