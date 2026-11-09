import { createClient } from "@supabase/supabase-js";
import { readContact } from "../_shared/contact-validation.ts";
import { readBody } from "../_shared/body.ts";
import { verifyTurnstile } from "./policy.ts";
const headers = {
  "Content-Type": "application/json",
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers });
Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  try {
    const body = JSON.parse(await readBody(req, 24576));
    if (body.website) return reply({ result: "sent" });
    const form = new FormData();
    for (const key of ["name", "email", "topic", "message"])
      if (typeof body[key] === "string") form.set(key, body[key]);
    // A submitted mode selects a stricter path, never a trusted identity.
    const student = body.student === true;
    if (student) {
      form.set("name", "Verified student");
      form.set("email", "unused@example.invalid");
    }
    const input = readContact(form);
    if (
      !input ||
      !Number.isInteger(body.elapsedMs) ||
      body.elapsedMs < 3000 ||
      body.elapsedMs > 86400000
    )
      return reply({ error: "Invalid request" }, 400);
    const secret = (Deno.env.get("TURNSTILE_SECRET_KEY") ?? "").trim();
    const hosts = (Deno.env.get("TURNSTILE_ALLOWED_HOSTNAMES") ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (!secret || !hosts.length)
      return reply({ error: "Contact unavailable" }, 503);
    let verifierUnavailable = false;
    const verified = await verifyTurnstile(
      body.token,
      secret,
      hosts,
      fetch,
      (diagnostic) => {
        verifierUnavailable =
          diagnostic.reason === "provider_unavailable" ||
          diagnostic.errorCodes?.some((code) =>
            [
              "invalid-input-secret",
              "missing-input-secret",
              "internal-error",
            ].includes(code),
          ) === true;
        // Public hostnames and provider codes only; no credentials or visitor contents.
        console.warn(
          JSON.stringify({
            event: "contact_verification_failed",
            ...diagnostic,
            allowedHosts: hosts,
          }),
        );
      },
    );
    if (!verified)
      return reply(
        {
          error: verifierUnavailable
            ? "Contact unavailable"
            : "Verification failed",
        },
        verifierUnavailable ? 503 : 403,
      );
    const db = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    if (student) {
      const bearer = req.headers.get("authorization") ?? "";
      if (!bearer.startsWith("Bearer "))
        return reply({ error: "Verification required" }, 401);
      const token = bearer.slice(7);
      const {
        data: { user },
        error: authError,
      } = await db.auth.getUser(token);
      if (authError || !user)
        return reply({ error: "Verification required" }, 401);
      // Verify claims independently; never trust a decoded, unverified JWT.
      const { data: claimsData, error: claimsError } =
        await db.auth.getClaims(token);
      const sessionId = claimsData?.claims?.session_id;
      if (
        claimsError ||
        claimsData?.claims?.sub !== user.id ||
        typeof sessionId !== "string" ||
        !/^[0-9a-f-]{36}$/i.test(sessionId)
      )
        return reply({ error: "Verification required" }, 401);
      const { data, error } = await db.rpc("send_student_contact_message", {
        p_user_id: user.id,
        p_session_id: sessionId,
        p_topic: input.topic,
        p_subject: typeof body.subject === "string" ? body.subject.trim() : "",
        p_message: input.message,
        p_elapsed_ms: body.elapsedMs,
      });
      if (data === "unauthorized")
        return reply({ error: "Verification required" }, 401);
      return error
        ? reply({ error: "Contact unavailable" }, 503)
        : reply({ result: data });
    }
    const { data, error } = await db.rpc("send_contact_message", {
      p_name: input.name,
      p_email: input.email,
      p_topic: input.topic,
      p_message: input.message,
      p_website: "",
      p_elapsed_ms: body.elapsedMs,
    });
    return error
      ? reply({ error: "Contact unavailable" }, 503)
      : reply({ result: data });
  } catch (error) {
    return reply(
      {
        error:
          error instanceof Error && error.message === "body_limit"
            ? "Request too large"
            : "Invalid request",
      },
      error instanceof Error && error.message === "body_limit" ? 413 : 400,
    );
  }
});
