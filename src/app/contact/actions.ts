"use server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { readContact, type ContactState } from "@/lib/contact/validation";
export async function sendContact(
  _state: ContactState,
  form: FormData,
): Promise<ContactState> {
  // Honeypot deliberately returns the ordinary success state without storing anything.
  if (typeof form.get("website") === "string" && form.get("website"))
    return { success: true };
  const input = readContact(form);
  if (!input)
    return {
      error:
        "Check your name, email, topic and message. Messages must contain 10–4,000 characters.",
    };
  const started = Number(form.get("started_at"));
  const elapsed = Date.now() - started;
  if (!Number.isSafeInteger(started) || elapsed < 3000 || elapsed > 86400000)
    return {
      error:
        "Please wait a few seconds before sending. Refresh the page if this form has been open for a day.",
    };
  const config = getSupabaseConfig();
  if (!config)
    return {
      error: "Contact is temporarily unavailable. Please try again later.",
    };
  const token = form.get("turnstile_token");
  if (typeof token !== "string" || !token || token.length > 2048)
    return { error: "Complete the verification before sending." };
  try {
    const response = await fetch(`${config.url}/functions/v1/contact-intake`, {
      method: "POST",
      headers: { apikey: config.key, "Content-Type": "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
      body: JSON.stringify({ ...input, token, elapsedMs: elapsed }),
    });
    const data = await response.json();
    if (response.ok && data.result === "sent") return { success: true };
    if (response.ok && data.result === "rate_limited")
      return {
        error:
          "The sending limit has been reached. Please try again after the next hour starts.",
      };
    if (response.status === 403)
      return { error: "Verification expired or failed. Please verify again." };
  } catch {
    /* Never return provider details, tokens or credentials. */
  }
  return { error: "Your message could not be saved. Please try again later." };
}
