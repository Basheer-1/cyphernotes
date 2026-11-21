import { mobileAuthReady } from "@/lib/mobile-auth/ready";
import { NextResponse, type NextRequest } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { UUID } from "@/lib/notes/validation";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Vary": "Authorization",
};
const failure = (status: number, message: string) =>
  NextResponse.json({ error: message }, { status, headers });

/** Mobile-authenticated reader; existing note-media authorizes every page. */
export async function GET(request: NextRequest) {
  if (!mobileAuthReady()) {
    return failure(503, "Mobile reader is not enabled.");
  }
  const query = request.nextUrl.searchParams;
  const operation = query.get("op");
  const noteIds = query.getAll("id");
  const pageValues = query.getAll("page");
  if (
    (operation !== "manifest" && operation !== "page") ||
    noteIds.length !== 1 || !UUID.test(noteIds[0]) ||
    (operation === "page" &&
      (pageValues.length !== 1 || !/^[1-9]\d?$/.test(pageValues[0]) ||
        Number(pageValues[0]) > 60)) ||
    (operation === "manifest" && pageValues.length !== 0)
  ) return failure(400, "Invalid reader request.");

  const bearer = request.headers.get("authorization") ?? "";
  const match = /^Bearer ([A-Za-z0-9._-]{30,4096})$/.exec(bearer);
  if (!match) return failure(401, "Sign-in required.");

  try {
    const config = getSupabaseConfig();
    if (!config) return failure(503, "Reader unavailable.");
    const scoped = createSupabaseClient(config.url, config.key, {
      global: { headers: { Authorization: "Bearer " + match[1] } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: identityError } =
      await scoped.auth.getUser(match[1]);
    if (identityError || !user) return failure(401, "Sign-in required.");

    const { data: name, error: readerError } =
      await scoped.rpc("student_reader_profile");
    if (readerError || typeof name !== "string" || !name) {
      return failure(403, "Student access unavailable.");
    }

    const edgeResponse = await fetch(
      config.url + "/functions/v1/note-media",
      {
        method: "POST",
        headers: {
          apikey: config.key,
          Authorization: "Bearer " + match[1],
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          op: operation, id: noteIds[0],
          ...(operation === "page" ? { page: Number(pageValues[0]) } : {}),
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      },
    );
    if (edgeResponse.status === 404) return failure(404, "Page not found.");
    if (edgeResponse.status === 429) {
      return NextResponse.json(
        { error: "Reader limit reached. Retry later." },
        { status: 429, headers: { ...headers, "Retry-After": "60" } },
      );
    }
    if (!edgeResponse.ok) return failure(503, "Reader unavailable.");

    const result: unknown = await edgeResponse.json();
    if (!result || typeof result !== "object") {
      return failure(503, "Reader unavailable.");
    }
    const payload = result as Record<string, unknown>;
    if (operation === "manifest") {
      if (!Array.isArray(payload.pages) || typeof payload.title !== "string") {
        return failure(503, "Reader unavailable.");
      }
      return NextResponse.json({
        title: payload.title,
        description: payload.description,
        pageCount: payload.pageCount,
        pages: payload.pages,
      }, { headers });
    }
    if (typeof payload.url !== "string" ||
        !payload.url.startsWith("https://") ||
        typeof payload.expiresIn !== "number") {
      return failure(503, "Page unavailable.");
    }
    return NextResponse.json({
      url: payload.url, expiresIn: payload.expiresIn,
    }, { headers });
  } catch {
    return failure(503, "Reader unavailable.");
  }
}
