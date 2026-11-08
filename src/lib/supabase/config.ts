/** Only the project's public URL and publishable key belong here. */
export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  // Refuse accidental privileged-key configuration before sending any requests.
  if (!key.startsWith("sb_publishable_")) {
    throw new Error(
      "Configure a Supabase publishable key, not a secret or legacy key.",
    );
  }
  return { url, key };
}
