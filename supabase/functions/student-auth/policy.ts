export const GENERIC =
  "If eligible, check the email used for your account or first registration.";
export const FAILURE =
  "Unable to verify. Check your code or request a new one.";
export function studentId(value: unknown) {
  if (typeof value !== "string") return null;
  const id = value.trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9-]{0,31}$/.test(id) ? id : null;
}
export function otpCode(value: unknown) {
  return typeof value === "string" && /^\d{6}$/.test(value) ? value : null;
}
export async function keyedLookup(id: string, secret: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const bytes = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, enc.encode(id)),
  );
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
export async function sameSecret(value: string, expected: string) {
  const enc = new TextEncoder();
  const [a, b] = await Promise.all(
    [value, expected].map((x) =>
      crypto.subtle.digest("SHA-256", enc.encode(x)),
    ),
  );
  return (
    new Uint8Array(a).reduce((n, x, i) => n | (x ^ new Uint8Array(b)[i]), 0) ===
    0
  );
}

export function candidateEmail(value: unknown) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ? email
    : null;
}
