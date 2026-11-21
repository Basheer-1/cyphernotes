import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { mobileAuthReady } from "@/lib/mobile-auth/ready";
import { UUID } from "@/lib/notes/validation";
import { validMessage } from "@/lib/forum/validation";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Vary": "Authorization",
};
const fail = (code: number, message: string) =>
  NextResponse.json({ error: message }, { status: code, headers });

async function limitedJson(req: Request) {
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return null;
  const reader = req.body?.getReader();
  if (!reader) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 8000) {
        await reader.cancel();
        return null;
      }
      parts.push(value);
    }
    const bytes = new Uint8Array(size);
    let pos = 0;
    for (const part of parts) { bytes.set(part, pos); pos += part.length; }
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

/**
 * Native Community writes use the exact forum_post RPC and live reader grant.
 * DB applies existing cooldown, moderation, bans and student limits.
 */
export async function POST(req: Request) {
  if (!mobileAuthReady())
    return fail(503, "Mobile posting is not enabled.");
  const token = /^Bearer ([A-Za-z0-9._-]{30,4096})$/.exec(
    req.headers.get("authorization") ?? "",
  );
  if (!token) return fail(401, "Student sign-in required.");

  const body = await limitedJson(req);
  if (!body) return fail(400, "Invalid post request.");
  const op = body.op;
  if (op !== "discussion" && op !== "reply")
    return fail(400, "Invalid post request.");

  const message = body.body;
  if (!validMessage(message, op === "discussion" ? 10 : 1,
                     op === "discussion" ? 6000 : 3000))
    return fail(400, "Invalid message length.");

  const title = op === "discussion" ? body.title : "";
  const category = op === "discussion" ? body.category : "questions";
  const thread = op === "reply" ? body.thread : null;

  if (op === "discussion" &&
      (!validMessage(title, 3, 160) ||
        /[\r\n\t]/.test(title) ||
        !["questions", "study", "announcements"].includes(category as string)))
    return fail(400, "Invalid discussion.");
  if (op === "reply" && (typeof thread !== "string" || !UUID.test(thread)))
    return fail(400, "Invalid discussion.");

  try {
    const config = getSupabaseConfig();
    if (!config) return fail(503, "Community unavailable.");
    const db = createSupabaseClient(config.url, config.key, {
      global: { headers: { Authorization: "Bearer " + token[1] } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: identityError } =
      await db.auth.getUser(token[1]);
    if (identityError || !user) return fail(401, "Student sign-in required.");
    const { data: reader, error: readerError } =
      await db.rpc("student_reader_profile");
    if (readerError || typeof reader !== "string" || !reader)
      return fail(403, "Student access unavailable.");

    const { data, error } = await db.rpc("forum_post", {
      p_title: title,
      p_body: message,
      p_category: category,
      ...(op === "reply" ? { p_thread: thread } : {}),
    });
    if (error) return fail(429, "Posting limit, restriction or discussion lock.");
    if (op === "discussion") {
      if (typeof data !== "string" || !UUID.test(data))
        return fail(503, "Community unavailable.");
      return NextResponse.json({ id: data }, { status: 201, headers });
    }
    return NextResponse.json({ posted: true }, { status: 201, headers });
  } catch {
    return fail(503, "Community unavailable.");
  }
}
