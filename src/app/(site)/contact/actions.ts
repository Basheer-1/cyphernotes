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
  // The browser never selects the identity mode or supplies trusted identity.
  // Validate timing before initializing request-scoped Auth.
  const earlyStarted = Number(form.get("started_at"));
  if (
    !Number.isSafeInteger(earlyStarted) ||
    Date.now() - earlyStarted < 3000 ||
    Date.now() - earlyStarted > 86400000
  )
    return {
      error:
        "Please wait a few seconds before sending. Refresh an expired form.",
    };
  const { getReader, hasStudentIdentity } = await import(
    "@/lib/students/access"
  );
  const reader = await getReader();
  const student = await hasStudentIdentity(reader);
  const subject =
    typeof form.get("subject") === "string"
      ? String(form.get("subject")).trim()
      : "";
  if (
    student &&
    (subject.length < 3 ||
      subject.length > 160 ||
      /[\x00-\x1f\x7f]/.test(subject))
  )
    return { error: "Enter a subject containing 3–160 characters." };
  const safeForm = new FormData();
  for (const key of ["name", "email", "topic", "message"])
    safeForm.set(key, String(form.get(key) ?? ""));
  if (student) {
    safeForm.set("name", "Verified student");
    safeForm.set("email", "unused@example.invalid");
  }
  const input = readContact(safeForm);
  if (!input)
    return {
      error:
        "Check the form fields. Messages must contain 10–4,000 characters.",
    };
  const elapsed = Date.now() - earlyStarted;
  const config = getSupabaseConfig();
  if (!config)
    return {
      error: "Contact is temporarily unavailable. Please try again later.",
    };
  const token = form.get("turnstile_token");
  if (typeof token !== "string" || !token || token.length > 2048)
    return { error: "Complete the verification before sending." };
  try {
    const {
      data: { session },
    } = reader
      ? await reader.db.auth.getSession()
      : { data: { session: null } };
    if (student && !session)
      return { error: "Sign in again before submitting." };
    const response = await fetch(`${config.url}/functions/v1/contact-intake`, {
      method: "POST",
      headers: {
        apikey: config.key,
        "Content-Type": "application/json",
        ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
      body: JSON.stringify({
        ...input,
        subject: student ? subject : undefined,
        student,
        token,
        elapsedMs: elapsed,
      }),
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
