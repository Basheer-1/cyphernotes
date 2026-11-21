import { mobileAuthReady } from "@/lib/mobile-auth/ready";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import {
  studentId, candidateEmail, otpCode,
} from "../../../../../../supabase/functions/student-auth/policy";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};
const answer = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers });

async function smallJson(request: Request): Promise<Record<string, unknown> | null> {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 4096) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const buffer = new Uint8Array(size);
    let position = 0;
    for (const part of chunks) {
      buffer.set(part, position);
      position += part.length;
    }
    const parsed: unknown = JSON.parse(new TextDecoder().decode(buffer));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

async function captchaValid(token: unknown) {
  const secret = process.env.MOBILE_AUTH_TURNSTILE_HOSTNAME === "smiunotes.com"
    ? process.env.MOBILE_TURNSTILE_SECRET_KEY
    : (process.env.MOBILE_TURNSTILE_SECRET_KEY ?? process.env.TURNSTILE_SECRET_KEY);
  const hostname = process.env.MOBILE_AUTH_TURNSTILE_HOSTNAME;
  if (!secret || !hostname || typeof token !== "string" ||
      token.length < 10 || token.length > 2048) return false;
  try {
    const form = new URLSearchParams({ secret, response: token });
    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      { method: "POST", body: form, cache: "no-store",
        signal: AbortSignal.timeout(8000) },
    );
    if (!response.ok) return false;
    const data = await response.json();
    return data.success === true &&
      data.hostname === hostname && data.action === "mobile_login";
  } catch {
    return false;
  }
}

async function broker(input: object) {
  const config = getSupabaseConfig();
  const key = process.env.STUDENT_BROKER_KEY;
  if (!config || !key || key.length < 32 ||
      process.env.STUDENT_OTP_ENABLED !== "true") return null;
  const response = await fetch(config.url + "/functions/v1/student-auth", {
    method: "POST",
    headers: {
      "apikey": config.key,
      "Content-Type": "application/json",
      "x-student-broker-key": key,
    },
    body: JSON.stringify(input),
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  // Do not relabel broker outages (including GoTrue 500s) as a wrong password.
  // Never relay raw provider messages or account-existence details.
  if (response.status === 409) return { error: "DEVICE_LIMIT" };
  if (response.status === 401) return { error: "INVALID_CREDENTIALS" };
  if (!response.ok) return { error: "BROKER_UNAVAILABLE" };
  return await response.json();
}

function scopedClient() {
  const config = getSupabaseConfig();
  if (!config) return null;
  return createSupabaseClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false,
      detectSessionInUrl: false },
  });
}

function validSession(value: unknown): value is {
  access_token: string; refresh_token: string;
} {
  if (!value || typeof value !== "object") return false;
  const input = value as Record<string, unknown>;
  return typeof input.access_token === "string" &&
    typeof input.refresh_token === "string" &&
    input.access_token.length > 30 &&
    input.refresh_token.length > 20;
}

/**
 * Opt-in mobile session broker. Disabled by default in every environment.
 * A CAPTCHA token is required for anonymous password/send operations.
 * No broker key or service role is ever exposed to Flutter.
 */
export async function POST(request: Request) {
  // Per-request random correlation ID: no account, credential, or token data.
  const trace = crypto.randomUUID();
  const diagnose = (stage: string, result: string, code?: string) => {
    console.info(JSON.stringify({
      event: "mobile_auth_diagnostic",
      trace,
      stage,
      result,
      ...(code && /^[A-Z0-9_]{1,12}$/i.test(code) ? { code } : {}),
    }));
  };
  if (!mobileAuthReady()) {
    return answer({ error: "Mobile sign-in is not enabled." }, 503);
  }

  const input = await smallJson(request);
  if (!input) return answer({ error: "Invalid request." }, 400);
  const op = input.op;
  if (op !== "password" && op !== "send" && op !== "verify" && op !== "recover")
    return answer({ error: "Invalid request." }, 400);

  if ((op === "password" || op === "send" || op === "recover") &&
      !await captchaValid(input.turnstileToken)) {
    return answer({ error: "Security verification required." }, 403);
  }

  try {
    if (op === "recover") {
      const id = studentId(input.studentId);
      const email = candidateEmail(input.email);
      const details = typeof input.details === "string"
        ? input.details.trim() : "";
      if (!id || !email || details.length < 10 ||
          details.length > 2000 || /[\x00-\x1f\x7f]/.test(details))
        return answer({ error: "Invalid recovery request." }, 400);
      // The existing broker handles its own durable abuse controls.
      // This deliberately never changes account ownership or email.
      const result = await broker({
        op: "recover", studentId: id, email, details,
      });
      if (!result?.message)
        return answer({ error: "Recovery is temporarily unavailable." }, 503);
      return answer({
        message: "If eligible, the team will review your request.",
      });
    }
    if (op === "send") {
      const id = studentId(input.studentId);
      const email = input.email === undefined || input.email === null ||
        input.email === "" ? null : candidateEmail(input.email);
      if (!id || (input.email && !email))
        return answer({ error: "Invalid registration request." }, 400);
      const result = await broker({ op: "send", studentId: id, email });
      if (typeof result?.challenge !== "string" ||
          !/^[0-9a-f-]{36}$/i.test(result.challenge))
        return answer({ error: "Verification unavailable." }, 503);
      return answer({
        challenge: result.challenge,
        message: "If eligible, check the email used for your account.",
      });
    }

    let result: {
      session?: unknown; error?: string;
    } | null = null;
    if (op === "password") {
      const id = studentId(input.studentId);
      const password = input.password;
      if (!id || typeof password !== "string" ||
          password.length < 1 || password.length > 1024)
        return answer({ error: "Invalid credentials." }, 400);
      result = await broker({ op, studentId: id, password });
    } else {
      if (typeof input.challenge !== "string" ||
          !/^[0-9a-f-]{36}$/i.test(input.challenge) ||
          !otpCode(input.code) ||
          typeof input.newPassword !== "string" ||
          input.newPassword.length < 12 || input.newPassword.length > 128) {
        return answer({ error: "Invalid verification request." }, 400);
      }
      result = await broker({
        op: "verify", challenge: input.challenge, code: input.code,
      });
    }

    if (op === "password") diagnose("broker", result?.error === "DEVICE_LIMIT" ? "device_limit" : result?.error === "BROKER_UNAVAILABLE" ? "unavailable" : validSession(result?.session) ? "session_received" : "no_session");
    if (result?.error === "DEVICE_LIMIT")
      return answer({ error: "Maximum device limit reached." }, 409);
    if (result?.error === "BROKER_UNAVAILABLE" || !result)
      return answer({ error: "Sign-in temporarily unavailable." }, 503);
    if (!validSession(result?.session))
      return answer({ error: "Invalid credentials or verification." }, 401);

    const db = scopedClient();
    if (!db) return answer({ error: "Sign-in unavailable." }, 503);
    // Bind the verified Supabase token to database calls explicitly.
    // A server-only client must never depend on in-memory Auth persistence
    // to forward its bearer token to RLS/RPC calls.
    const { data: session, error: sessionError } =
      await db.auth.setSession(result.session);
    if (op === "password") diagnose("session_validation", sessionError ? "error" : session.user ? "accepted" : "no_user", sessionError?.code);
    if (sessionError || !session.user) {
      return answer({ error: "Sign-in unavailable." }, 503);
    }
    const config = getSupabaseConfig();
    if (!config) return answer({ error: "Sign-in unavailable." }, 503);
    const sessionDb = createSupabaseClient(config.url, config.key, {
      global: { headers: {
        Authorization: "Bearer " + result.session.access_token,
      } },
      auth: { persistSession: false, autoRefreshToken: false,
        detectSessionInUrl: false },
    });

    if (op === "password") {
      // The same durable four-device/read grant as the Next.js website.
      const { data: granted, error } =
        await sessionDb.rpc("register_student_password_session");
      diagnose("reader_grant", error ? "rpc_error" : granted === true ? "accepted" : "denied", error?.code);
      if (error || granted !== true) {
        await db.auth.signOut({ scope: "local" });
        return answer({ error: "Account access unavailable." }, 403);
      }
    } else {
      // Mirrors web OTP enrollment after the broker's atomic claim completion.
      const { error } = await db.auth.updateUser({
        password: input.newPassword as string,
      });
      if (error) {
        await db.auth.signOut({ scope: "local" });
        return answer({ error: "Unable to set account password." }, 503);
      }
    }

    const { data: verification, error: verificationError } =
      await sessionDb.rpc("student_verification_status");
    if (op === "password") diagnose("verification_status", verificationError ? "rpc_error" : "accepted", verificationError?.code);
    if (verificationError) {
      await db.auth.signOut({ scope: "local" });
      return answer({ error: "Verification status unavailable." }, 503);
    }

    if (op === "password") diagnose("login", "complete");
    return answer({
      session: result.session,
      verification_status: verification?.status ?? "unknown",
    });
  } catch {
    diagnose("handler", "exception");
    return answer({ error: "Sign-in temporarily unavailable." }, 503);
  }
}

/** Public feature discovery without returning keys or tokens. */
export function GET() {
  return answer({ enabled: mobileAuthReady() });
}
