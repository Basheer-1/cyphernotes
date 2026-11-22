import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { mobileAuthReady } from "@/lib/mobile-auth/ready";
import { UUID } from "@/lib/notes/validation";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Vary": "Authorization",
};
const json = (payload: unknown, status = 200) =>
  NextResponse.json(payload, { status, headers });

async function authorize(request: Request) {
  const match = /^Bearer ([A-Za-z0-9._-]{30,4096})$/.exec(
    request.headers.get("authorization") ?? "",
  );
  if (!match) return null;
  const config = getSupabaseConfig();
  if (!config) return null;
  const db = createClient(config.url, config.key, {
    global: { headers: { Authorization: "Bearer " + match[1] } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error } = await db.auth.getUser(match[1]);
  if (error || !user) return null;
  const { data: name, error: readerError } = await db.rpc(
    "student_reader_profile",
  );
  if (readerError || typeof name !== "string" || !name) return null;
  return { db, userId: user.id };
}

export async function GET(request: Request) {
  if (!mobileAuthReady()) return json({ error: "Unavailable." }, 503);
  try {
    const session = await authorize(request);
    if (!session) return json({ error: "Verified sign-in required." }, 401);
    const url = new URL(request.url);
    const views = url.searchParams.getAll("view");
    const view = views[0] ?? "bookmarks";
    if (views.length > 1 || !["bookmarks", "completed"].includes(view))
      return json({ error: "Invalid study library view." }, 400);
    const flag = view === "completed" ? "completed" : "saved";
    const { data, error } = await session.db
      .from("note_library")
      .select("note_id,updated_at,saved,completed")
      .eq(flag, true)
      .eq("user_id", session.userId)
      .order("updated_at", { ascending: false })
      .limit(200);
    if (error) return json({ error: "Bookmarks unavailable." }, 503);
    const ids = (data ?? []).map((entry) => entry.note_id);
    if (!ids.length) return json({ items: [] });
    // Fetch only titles the caller is already allowed to read.
    const { data: titles, error: titlesError } = await session.db.from("notes")
      .select("id,title").in("id", ids).eq("status", "published");
    if (titlesError) return json({ error: "Bookmarks unavailable." }, 503);
    const byId = new Map((titles ?? []).map((note) => [note.id, note.title]));
    return json({ items: (data ?? []).filter((entry) => byId.has(entry.note_id))
      .map((entry) => ({
        note_id: entry.note_id,
        title: byId.get(entry.note_id),
        created_at: entry.updated_at,
        saved: entry.saved,
        completed: entry.completed,
      })) });
  } catch {
    return json({ error: "Bookmarks unavailable." }, 503);
  }
}

export async function POST(request: Request) {
  if (!mobileAuthReady()) return json({ error: "Unavailable." }, 503);
  try {
    const session = await authorize(request);
    if (!session) return json({ error: "Verified sign-in required." }, 401);
    if (!request.headers.get("content-type")?.startsWith("application/json"))
      return json({ error: "Invalid request." }, 400);
    const raw = await request.text();
    if (raw.length > 512) return json({ error: "Invalid request." }, 400);
    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      return json({ error: "Invalid JSON." }, 400);
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload))
      return json({ error: "Invalid request." }, 400);
    const value = payload as Record<string, unknown>;
    if (!["save", "remove", "complete", "uncomplete"].includes(value.op as string) ||
      typeof value.note_id !== "string" || !UUID.test(value.note_id) ||
      Object.keys(value).some((key) => key !== "op" && key !== "note_id"))
      return json({ error: "Invalid bookmark." }, 400);

    // Reuse the exact website RPC, preserving saved/completed independently.
    const changingCompleted = value.op === "complete" || value.op === "uncomplete";
    const enabled = value.op === "save" || value.op === "complete";
    const { error } = await session.db.rpc("set_note_library_flag", {
      p_note_id: value.note_id,
      p_flag: changingCompleted ? "completed" : "saved",
      p_value: enabled,
    });
    if (error) return json({ error: "Study library action unavailable." }, 403);
    return json({ ok: true,
      ...(changingCompleted ? { completed: enabled } : { bookmarked: enabled }),
    });
  } catch {
    return json({ error: "Bookmarks unavailable." }, 503);
  }
}
