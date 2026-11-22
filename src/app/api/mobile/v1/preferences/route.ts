import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { mobileAuthReady } from "@/lib/mobile-auth/ready";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Vary": "Authorization",
};
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers });

async function authorized(request: Request) {
  const bearer = /^Bearer ([A-Za-z0-9._-]{30,4096})$/.exec(
    request.headers.get("authorization") ?? "",
  );
  if (!bearer) return null;
  const config = getSupabaseConfig();
  if (!config) return null;
  const db = createClient(config.url, config.key, {
    global: { headers: { Authorization: "Bearer " + bearer[1] } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.auth.getUser(bearer[1]);
  if (error || !data.user) return null;
  const { data: grant, error: grantError } =
    await db.rpc("student_reader_profile");
  if (grantError || typeof grant !== "string" || !grant) return null;
  return db;
}

export async function GET(request: Request) {
  if (!mobileAuthReady()) return json({ error: "Unavailable." }, 503);
  try {
    const db = await authorized(request);
    if (!db) return json({ error: "Verified sign-in required." }, 401);
    const { data, error } = await db.rpc("my_notification_preferences");
    if (error) return json({ error: "Preferences unavailable." }, 503);
    const record = data && typeof data === "object" && !Array.isArray(data)
      ? data as Record<string, unknown> : {};
    return json({
      notify_updates: record.notify_updates !== false,
      notify_notes: false,
      essential_alerts: true,
    });
  } catch {
    return json({ error: "Preferences unavailable." }, 503);
  }
}

export async function POST(request: Request) {
  if (!mobileAuthReady()) return json({ error: "Unavailable." }, 503);
  try {
    const db = await authorized(request);
    if (!db) return json({ error: "Verified sign-in required." }, 401);
    if (!request.headers.get("content-type")?.startsWith("application/json"))
      return json({ error: "Invalid request." }, 400);
    const raw = await request.text();
    if (raw.length > 128) return json({ error: "Invalid request." }, 400);
    let payload: unknown;
    try { payload = JSON.parse(raw); }
    catch { return json({ error: "Invalid request." }, 400); }
    if (!payload || typeof payload !== "object" || Array.isArray(payload))
      return json({ error: "Invalid request." }, 400);
    const value = payload as Record<string, unknown>;
    if (Object.keys(value).length !== 1 ||
        typeof value.notify_updates !== "boolean")
      return json({ error: "Only university updates can be configured." }, 400);
    // Website-equivalent rule: essential alerts stay on, note-publish spam OFF.
    const { error } = await db.rpc("set_my_notification_preferences", {
      p_updates: value.notify_updates, p_notes: false,
    });
    if (error) return json({ error: "Could not save preferences." }, 503);
    return json({ ok: true,
      notify_updates: value.notify_updates,
      notify_notes: false, essential_alerts: true,
    });
  } catch {
    return json({ error: "Preferences unavailable." }, 503);
  }
}
