/** Validate the response shape; the Supabase Auth server authenticates tokens.
 * Refresh token values may be 12 characters, not necessarily 20+.
 * No credential or token data is logged.
 */
export function validMobileSession(value: unknown): value is {
  access_token: string;
  refresh_token: string;
} {
  if (!value || typeof value !== "object") return false;
  const input = value as Record<string, unknown>;
  return typeof input.access_token === "string" &&
    typeof input.refresh_token === "string" &&
    input.access_token.length > 30 &&
    input.refresh_token.length >= 12;
}
