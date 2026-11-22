import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { mobileJson, verifiedMobileReader } from "@/lib/mobile-auth/native-forms";

const idShape = /^[0-9a-f-]{36}$/i;
async function smallJson(request: Request): Promise<Record<string, unknown> | null> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return null;
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 2048) { await reader.cancel(); return null; }
      chunks.push(value);
    }
    const buffer = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { buffer.set(chunk, offset); offset += chunk.length; }
    const parsed: unknown = JSON.parse(new TextDecoder().decode(buffer));
    return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown> : null;
  } catch { return null; } finally { reader.releaseLock(); }
}

/** Own-account security settings. All DB operations run with the caller's
 * RLS-enforced access token; no client-selected user ID or service role. */
export async function GET(request: Request) {
  try {
    const reader = await verifiedMobileReader(request);
    if (!reader) return mobileJson({ error: "Sign-in required." }, 401);
    const [devices, notification] = await Promise.all([
      reader.db.rpc("my_active_devices"),
      reader.db.rpc("my_notification_preferences"),
    ]);
    if (devices.error || !Array.isArray(devices.data))
      return mobileJson({ error: "Devices unavailable." }, 503);
    return mobileJson({
      devices: devices.data.map((d: Record<string, unknown>) => ({
        id: d.id, nickname: d.nickname, user_agent: d.user_agent,
        last_seen: d.last_seen, created_at: d.created_at, current: d.current,
      })),
      max_devices: 4,
      notify_updates: notification.data?.notify_updates !== false,
    });
  } catch { return mobileJson({ error: "Settings unavailable." }, 503); }
}

export async function POST(request: Request) {
  try {
    const reader = await verifiedMobileReader(request);
    if (!reader) return mobileJson({ error: "Sign-in required." }, 401);
    const body = await smallJson(request);
    if (!body) return mobileJson({ error: "Invalid request." }, 400);
    if (body.op === "rename_device" || body.op === "remove_device") {
      if (typeof body.session_id !== "string" || !idShape.test(body.session_id))
        return mobileJson({ error: "Invalid device." }, 400);
      if (body.op === "rename_device") {
        const nickname = typeof body.nickname === "string" ? body.nickname.trim() : "";
        if (nickname.length < 2 || nickname.length > 60)
          return mobileJson({ error: "Use a 2–60 character device name." }, 400);
        const { data, error } = await reader.db.rpc("rename_my_device", {
          p_session_id: body.session_id, p_nickname: nickname,
        });
        return !error && data === true
          ? mobileJson({ ok: true })
          : mobileJson({ error: "Could not rename this device." }, 403);
      }
      const { data, error } = await reader.db.rpc("remove_my_device", {
        p_session_id: body.session_id,
      });
      return !error && data === true
        ? mobileJson({ ok: true })
        : mobileJson({ error: "Could not sign out this device." }, 403);
    }
    if (body.op === "change_password") {
      const current = body.current_password;
      const next = body.new_password;
      const confirm = body.confirm_password;
      if (typeof current !== "string" || !current || current.length > 1024 ||
          typeof next !== "string" || next.length < 12 || next.length > 128 ||
          next !== confirm || current === next)
        return mobileJson({ error: "Invalid password change request." }, 400);
      if (!reader.user.email) return mobileJson({ error: "Sign in again." }, 403);
      const config = getSupabaseConfig();
      if (!config) return mobileJson({ error: "Auth unavailable." }, 503);
      // Validate the current password in a separate, ephemeral client.
      const verify = createClient(config.url, config.key, {
        auth: { persistSession: false, autoRefreshToken: false,
          detectSessionInUrl: false },
      });
      const result = await verify.auth.signInWithPassword({
        email: reader.user.email, password: current,
      });
      if (result.error || result.data.user?.id !== reader.user.id)
        return mobileJson({ error: "Current password not accepted." }, 403);
      await verify.auth.signOut({ scope: "local" });
      // GoTrue Auth update needs a session; pass the already verified
      // caller bearer directly rather than storing a server-side session.
      const changed = await fetch(config.url + "/auth/v1/user", {
        method: "PUT",
        headers: {
          apikey: config.key,
          Authorization: "Bearer " + reader.token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ password: next, current_password: current }),
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      return changed.ok
        ? mobileJson({ ok: true })
        : mobileJson({ error: "Password update not accepted." }, 503);
    }
    return mobileJson({ error: "Unsupported settings action." }, 400);
  } catch { return mobileJson({ error: "Settings request unavailable." }, 503); }
}
