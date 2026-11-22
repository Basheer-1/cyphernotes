import { mobileAuthReady } from "@/lib/mobile-auth/ready";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};
const reply = (status: number, data: object) =>
  NextResponse.json(data, { status, headers });

function isToken(value: unknown): value is string {
  return typeof value === "string" && value.length >= 20 &&
    value.length <= 4096 && /^[A-Za-z0-9._-]+$/.test(value);
}

async function parseBody(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 5000) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    const data: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return data && typeof data === "object" && !Array.isArray(data)
      ? data as Record<string, unknown> : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

/**
 * Refresh and revoke are deliberately OFF in every environment unless the
 * mobile login feature gate is enabled. All privileges depend on live RPC.
 */
export async function POST(request: Request) {
  if (!mobileAuthReady())
    return reply(503, { error: "Mobile sessions are not enabled." });

  const body = await parseBody(request);
  if (!body || (body.op !== "refresh" && body.op !== "logout" && body.op !== "logout_all"))
    return reply(400, { error: "Invalid session request." });
  const config = getSupabaseConfig();
  if (!config) return reply(503, { error: "Session service unavailable." });

  try {
    if (body.op === "refresh") {
      if (!isToken(body.refreshToken))
        return reply(400, { error: "Invalid refresh request." });

      const db = createSupabaseClient(config.url, config.key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await db.auth.refreshSession({
        refresh_token: body.refreshToken,
      });
      if (error || !data.session || !data.user) {
        return reply(401, { error: "Session expired. Sign in again." });
      }
      const { data: grant, error: grantError } =
        await db.rpc("student_reader_profile");
      if (grantError || typeof grant !== "string" || !grant) {
        await db.auth.signOut({ scope: "local" });
        return reply(403, { error: "Student access revoked." });
      }
      const { data: verification, error: statusError } =
        await db.rpc("student_verification_status");
      if (statusError) {
        await db.auth.signOut({ scope: "local" });
        return reply(503, { error: "Verification unavailable." });
      }
      return reply(200, {
        session: {
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        },
        verification_status: verification?.status ?? "unknown",
      });
    }

    const bearer = request.headers.get("authorization") ?? "";
    const match = /^Bearer ([A-Za-z0-9._-]{30,4096})$/.exec(bearer);
    if (!match) return reply(401, { error: "Sign-in required." });
    const db = createSupabaseClient(config.url, config.key, {
      global: { headers: { Authorization: "Bearer " + match[1] } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: identity, error: identityError } =
      await db.auth.getUser(match[1]);
    if (identityError || !identity.user)
      return reply(401, { error: "Session expired." });

    // Same per-device grant revoke as the website; do not silently ignore
    // a failed revoke or claim the user has been signed out.
    const { error: revokeError } =
      await db.rpc("revoke_student_sessions", { p_all: body.op === "logout_all" });
    if (revokeError)
      return reply(503, { error: "Unable to revoke session." });

    const scope = body.op === "logout_all" ? "global" : "local";
    const response = await fetch(config.url + "/auth/v1/logout?scope=" + scope, {
      method: "POST",
      headers: {
        apikey: config.key,
        Authorization: "Bearer " + match[1],
      },
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) {
      return reply(503, { error: "Session revoke confirmation unavailable." });
    }
    return reply(200, { signed_out: true });
  } catch {
    return reply(503, { error: "Session service unavailable." });
  }
}
