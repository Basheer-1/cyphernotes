import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Vary": "Authorization",
};

function fail(status: number, message: string) {
  return NextResponse.json({ error: message }, { status, headers });
}

/**
 * Self-profile only. This endpoint does not accept a Student ID or user ID:
 * ownership is derived exclusively from a validated Supabase access token.
 * The native password/OTP session exchange is NOT provided here.
 */
export async function GET(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer ([A-Za-z0-9._-]{30,4096})$/.exec(header);
  if (!match) return fail(401, "Sign-in required.");

  try {
    const config = getSupabaseConfig();
    if (!config) return fail(503, "Profile unavailable.");

    const db = createSupabaseClient(config.url, config.key, {
      global: { headers: { Authorization: "Bearer " + match[1] } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    // getUser contacts Auth; do not trust caller-claimed IDs or decoded JWT alone.
    const { data: { user }, error: authError } = await db.auth.getUser(match[1]);
    if (authError || !user) return fail(401, "Sign-in required.");

    // This RPC is the same live reader-grant check used by the web application.
    const { data: studentName, error: grantError } =
      await db.rpc("student_reader_profile");
    if (grantError || typeof studentName !== "string" || !studentName)
      return fail(403, "Student access unavailable.");

    const [{ data: profile, error: profileError },
      { data: verification, error: verificationError }] = await Promise.all([
      db.rpc("account_profile"),
      db.rpc("student_verification_status"),
    ]);
    if (profileError || verificationError || !profile)
      return fail(503, "Profile temporarily unavailable.");

    return NextResponse.json({
      student_name: profile.student_name,
      student_id: profile.student_id,
      department: profile.department,
      role: profile.role,
      account_status: profile.account_status,
      verified_email: profile.verified_email,
      profile_id: profile.profile_id,
      avatar_version: profile.avatar_version,
      verification_status: verification?.status ?? "unknown",
      verification_expires_at: typeof verification?.expires_at === "string"
        ? verification.expires_at : null,
    }, { headers });
  } catch {
    return fail(503, "Profile temporarily unavailable.");
  }
}
