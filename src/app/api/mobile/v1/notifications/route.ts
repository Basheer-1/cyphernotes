import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { mobileAuthReady } from "@/lib/mobile-auth/ready";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  Vary: "Authorization",
};
const fail = (status: number, error: string) =>
  NextResponse.json({ error }, { status, headers });

async function memberClient(request: Request) {
  const token = /^Bearer ([A-Za-z0-9._-]{30,4096})$/.exec(
    request.headers.get("authorization") ?? "",
  );
  if (!token) return null;
  const config = getSupabaseConfig();
  if (!config) return null;
  const db = createSupabaseClient(config.url, config.key, {
    global: { headers: { Authorization: "Bearer " + token[1] } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error } = await db.auth.getUser(token[1]);
  if (error || !user) return null;
  // Live check: rejected and revoked accounts must not read or mutate inbox.
  const { data: name, error: grantError } =
    await db.rpc("student_reader_profile");
  if (grantError || typeof name !== "string" || !name) return null;
  return db;
}

/** Caller-only inbox. Existing Postgres RPC enforces auth.uid ownership. */
export async function GET(request: Request) {
  if (!mobileAuthReady())
    return fail(503, "Mobile notifications are not enabled.");
  try {
    const db = await memberClient(request);
    if (!db) return fail(401, "Student sign-in required.");
    const { data, error } = await db.rpc("my_member_notifications");
    if (error || !data || typeof data !== "object" ||
        !Array.isArray(data.items) || !Number.isInteger(data.unread))
      return fail(503, "Notifications unavailable.");
    return NextResponse.json(data, { headers });
  } catch {
    return fail(503, "Notifications unavailable.");
  }
}

/** Mark a single own notification read, or clear the caller's entire inbox. */
export async function POST(request: Request) {
  if (!mobileAuthReady())
    return fail(503, "Mobile notifications are not enabled.");
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return fail(415, "JSON required.");
  const length = Number(request.headers.get("content-length") ?? 0);
  if (!Number.isFinite(length) || length > 2048 || length < 0)
    return fail(413, "Request too large.");
  let input: unknown;
  const reader = request.body?.getReader();
  if (!reader) return fail(400, "Invalid request.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 2048) {
        await reader.cancel();
        return fail(413, "Request too large.");
      }
      chunks.push(value);
    }
    const buffer = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      buffer.set(chunk, offset);
      offset += chunk.byteLength;
    }
    input = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(buffer));
  } catch {
    return fail(400, "Invalid request.");
  } finally {
    reader.releaseLock();
  }
  if (!input || typeof input !== "object" || Array.isArray(input))
    return fail(400, "Invalid request.");
  const body = input as Record<string, unknown>;
  const read = body.op === "read";
  const clear = body.op === "clear";
  if ((!read && !clear) ||
      (read && (typeof body.id !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.id))) ||
      (clear && body.id !== undefined))
    return fail(400, "Invalid request.");
  try {
    const db = await memberClient(request);
    if (!db) return fail(401, "Student sign-in required.");
    if (read) {
      const { error } = await db.rpc("mark_member_notification_read", {
        p_id: body.id,
      });
      if (error) return fail(403, "Notification action unavailable.");
      return NextResponse.json({ ok: true }, { headers });
    }
    const { data, error } = await db.rpc("clear_my_member_notifications");
    if (error || !Number.isInteger(data) || data < 0)
      return fail(403, "Notification action unavailable.");
    return NextResponse.json({ ok: true, cleared: data }, { headers });
  } catch {
    return fail(503, "Notification action unavailable.");
  }
}
