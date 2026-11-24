import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { mobileAuthReady } from "@/lib/mobile-auth/ready";
import { invokeNoteMedia } from "@/lib/media/staff-storage";
import { boundedJson } from "@/lib/mobile-auth/bounded-json";

const headers = { "Cache-Control": "private, no-store, max-age=0",
  "Vary": "Authorization", "X-Content-Type-Options": "nosniff" };
const respond = (data: object, status = 200) =>
  NextResponse.json(data, { status, headers });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Native PDF upload broker. The Edge function independently validates JWT,
 * original object ownership, status, content size, and storage permissions.
 * Never return storage keys; only short-lived signed upload capabilities.
 */
export async function POST(request: Request) {
  if (!mobileAuthReady()) return respond({ error: "Mobile uploads unavailable." }, 503);
  try {
    const bearer = /^Bearer ([A-Za-z0-9._-]{30,4096})$/.exec(
      request.headers.get("authorization") ?? "");
    const config = getSupabaseConfig();
    if (!bearer || !config) return respond({ error: "Sign-in required." }, 401);
    const db = createSupabaseClient(config.url, config.key, {
      global: { headers: { Authorization: "Bearer " + bearer[1] } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: identity, error: identityError } = await db.auth.getUser(bearer[1]);
    if (identityError || !identity.user)
      return respond({ error: "Sign-in required." }, 401);
    const { data: staff, error: staffError } = await db.from("staff_members")
      .select("role").eq("user_id", identity.user.id).maybeSingle();
    if (staffError || !["contributor", "admin"].includes(staff?.role ?? ""))
      return respond({ error: "Contributor access required." }, 403);
    const { data: grant, error: grantError } = await db.rpc("student_reader_profile");
    if (grantError || typeof grant !== "string" || !grant)
      return respond({ error: "Account access unavailable." }, 403);
    const { data: profile, error: profileError } = await db.rpc("account_profile");
    if (profileError || profile?.account_status !== "active")
      return respond({ error: "Account access unavailable." }, 403);

    const input = await boundedJson(request, 2048);
    if (!input) return respond({ error: "Invalid media request." }, 400);
    const { op, id, bytes } = input as Record<string, unknown>;
    if (typeof id !== "string" || !UUID.test(id) ||
        !["prepare", "verify", "info", "remove", "original"].includes(String(op)))
      return respond({ error: "Invalid media request." }, 400);
    const { data: note, error: noteError } = await db.from("notes")
      .select("id,status").eq("id", id).eq("contributor_id", identity.user.id)
      .maybeSingle();
    if (noteError || note?.status !== "draft")
      return respond({ error: "Only your private drafts may be uploaded." }, 403);

    if (op === "info") {
      const result = await invokeNoteMedia(db, { op: "original-info", id });
      return respond({ exists: result?.exists === true });
    }

    // Owner-only ephemeral read for native page preparation. The Edge
    // function independently authorizes and signs the private original;
    // never disclose storage paths or credentials.
    if (op === "original") {
      const result = await invokeNoteMedia(db, { op: "original", id });
      const url = typeof result?.url === "string" ? result.url : "";
      const parsed = URL.canParse(url) ? new URL(url) : null;
      if (!parsed || parsed.protocol !== "https:" ||
          parsed.username || parsed.password)
        return respond({ error: "Original PDF unavailable." }, 503);
      return respond({ url, expires_in: 60 });
    }

    if (op === "remove") {
      // The existing note-media function rejects replacing an original when
      // conversion exists. Reset generated pages first in the native UI.
      const result = await invokeNoteMedia(db, { op: "remove-original", id });
      if (result?.ok !== true)
        return respond({ error: "Could not remove original PDF." }, 409);
      return respond({ ok: true });
    }

    if (op === "prepare") {
      if (typeof bytes !== "number" || !Number.isSafeInteger(bytes) ||
          bytes < 20 || bytes > 20 * 1024 * 1024)
        return respond({ error: "Choose a PDF smaller than 20 MiB." }, 400);
      const ticket = await invokeNoteMedia(db, {
        op: "upload-original", id, bytes,
      });
      if (ticket?.provider !== "r2" ||
          typeof ticket.url !== "string" || !ticket.url.startsWith("https://") ||
          !ticket.headers || typeof ticket.headers !== "object")
        return respond({ error: "Native uploads require configured R2 storage." }, 503);
      return respond({ ticket: {
        provider: "r2", url: ticket.url, headers: ticket.headers,
      } });
    }

    const verified = await invokeNoteMedia(db, { op: "verify-original", id });
    if (verified?.ok !== true)
      return respond({ error: "Unable to verify uploaded PDF." }, 503);
    return respond({ ok: true });
  } catch {
    return respond({ error: "Private media upload unavailable." }, 503);
  }
}
