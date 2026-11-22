import { getSupabaseConfig } from "@/lib/supabase/config";
import { mobileJson, verifiedMobileReader } from "@/lib/mobile-auth/native-forms";
import { readContact } from "@/lib/contact/validation";
import { mobileAuthReady } from "@/lib/mobile-auth/ready";

/** Native contact proxy to the same rate-limited, Turnstile-protected intake. */
export async function POST(request: Request) {
  if (!mobileAuthReady()) return mobileJson({ error: "Mobile contact is unavailable." }, 503);
  try {
    if (!request.headers.get("content-type")?.startsWith("application/json"))
      return mobileJson({ error: "Invalid request." }, 400);
    const raw = await request.text();
    if (raw.length > 8000) return mobileJson({ error: "Message too large." }, 413);
    const input: unknown = JSON.parse(raw);
    if (!input || typeof input !== "object" || Array.isArray(input))
      return mobileJson({ error: "Invalid request." }, 400);
    const body = input as Record<string, unknown>;
    const form = new FormData();
    for (const key of ["name", "email", "topic", "message"])
      if (typeof body[key] === "string") form.set(key, body[key]);
    const reader = await verifiedMobileReader(request);
    const isStudent = !!reader;
    if (isStudent) {
      form.set("name", "Verified student");
      form.set("email", "unused@example.invalid");
    }
    const contact = readContact(form);
    const subject = typeof body.subject === "string" ? body.subject.trim() : "";
    const elapsed = body.elapsedMs;
    if (!contact || !Number.isSafeInteger(elapsed) ||
        (elapsed as number) < 3000 || (elapsed as number) > 86400000 ||
        (isStudent && (subject.length < 3 || subject.length > 160)) ||
        typeof body.token !== "string" ||
        body.token.length < 10 || body.token.length > 2048)
      return mobileJson({ error: "Check your message and verification." }, 400);
    const config = getSupabaseConfig();
    if (!config) return mobileJson({ error: "Contact unavailable." }, 503);
    const response = await fetch(`${config.url}/functions/v1/contact-intake`, {
      method: "POST",
      headers: {
        apikey: config.key,
        "Content-Type": "application/json",
        ...(reader ? { Authorization: `Bearer ${reader.token}` } : {}),
      },
      body: JSON.stringify({
        name: contact.name, email: contact.email,
        topic: contact.topic, message: contact.message,
        student: isStudent, subject: isStudent ? subject : undefined,
        token: body.token, elapsedMs: elapsed,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
    });
    const result = await response.json();
    if (response.ok && result?.result === "sent")
      return mobileJson({ ok: true });
    if (response.ok && result?.result === "rate_limited")
      return mobileJson({ error: "Message limit reached. Please try later." }, 429);
    return mobileJson({ error: response.status === 403
      ? "Security verification expired. Try again." : "Message unavailable." },
      response.status === 403 ? 403 : 503);
  } catch {
    return mobileJson({ error: "Message unavailable." }, 503);
  }
}
