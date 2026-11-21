import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { mobileAuthReady } from "@/lib/mobile-auth/ready";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Vary": "Authorization",
};
function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers });
}
function isPushReady() {
  return mobileAuthReady() && process.env.MOBILE_PUSH_ENABLED === "true" &&
    process.env.MOBILE_PUSH_DEVICE_GRANTS_VERIFIED === "true";
}
const bearer = /^Bearer ([A-Za-z0-9._-]{30,4096})$/;
const deviceIdPattern = /^[A-Za-z0-9_-]{16,128}$/;
const fcmPattern = /^[A-Za-z0-9:_-]{30,4096}$/;

async function verifiedStudent(request: Request) {
  const token = bearer.exec(request.headers.get("authorization") ?? "");
  const config = getSupabaseConfig();
  if (!token || !config) return null;
  const client = createSupabaseClient(config.url, config.key, {
    global: { headers: { Authorization: "Bearer " + token[1] } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error } = await client.auth.getUser(token[1]);
  if (error || !user) return null;
  const { data: profile, error: grantError } =
    await client.rpc("student_reader_profile");
  if (grantError || typeof profile !== "string" || !profile) return null;
  return client;
}

async function smallJson(request: Request): Promise<Record<string, unknown> | null> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))
    return null;
  const lengthText = request.headers.get("content-length");
  if (lengthText && (!/^\d+$/.test(lengthText) || Number(lengthText) > 6144))
    return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 6144) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const buffer = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      buffer.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const input: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(buffer));
    return input && typeof input === "object" && !Array.isArray(input)
      ? input as Record<string, unknown> : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

/**
 * Dedicated, account-scoped Android FCM registration.
 * Requires explicit separate server and DB gates. The RPCs are not considered
 * deployed until their owner-only implementations have passed staging tests.
 * Never use a service-role client or disclose FCM token values in responses.
 */
export async function POST(request: Request) {
  if (!isPushReady()) return fail(503, "Android push is not enabled.");
  const input = await smallJson(request);
  if (!input || (input.op !== "register" && input.op !== "unregister") ||
      input.platform !== "android" ||
      typeof input.deviceId !== "string" ||
      !deviceIdPattern.test(input.deviceId) ||
      (input.op === "register" && (
        typeof input.token !== "string" || !fcmPattern.test(input.token)
      )) ||
      (input.op === "unregister" && input.token !== undefined))
    return fail(400, "Invalid push registration request.");

  try {
    const client = await verifiedStudent(request);
    if (!client) return fail(401, "Verified student sign-in required.");
    if (input.op === "register") {
      const { data, error } = await client.rpc("mobile_push_register", {
        p_device_id: input.deviceId,
        p_fcm_token: input.token,
      });
      if (error || data !== true) return fail(503, "Push registration unavailable.");
    } else {
      const { data, error } = await client.rpc("mobile_push_unregister", {
        p_device_id: input.deviceId,
      });
      if (error || data !== true) return fail(503, "Push removal unavailable.");
    }
    return NextResponse.json({ ok: true }, { headers });
  } catch {
    return fail(503, "Push registration unavailable.");
  }
}

export async function GET() {
  return fail(405, "Method not allowed.");
}
