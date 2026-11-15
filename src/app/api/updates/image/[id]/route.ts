import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { UUID } from "@/lib/notes/validation";

export const dynamic = "force-dynamic";
/** Browser image GET: fresh short-lived R2 URL generated on each request.
 * A request for an expired/archived/private post cannot mint a public URL. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response("Not found", { status: 404 });
  const db = await createClient();
  const { data, error } = await db.functions.invoke("updates-media", {
    body: { op: "read", id },
  });
  if (error || typeof data?.url !== "string")
    return new Response("Image unavailable", { status: 404, headers: { "Cache-Control": "no-store" } });
  let url: URL;
  try { url = new URL(data.url); } catch { return new Response("Invalid image", { status: 502 }); }
  if (url.protocol !== "https:" || !/^[a-f0-9]{32}[.]r2[.]cloudflarestorage[.]com$/i.test(url.hostname) ||
      !url.searchParams.has("X-Amz-Signature"))
    return new Response("Invalid image", { status: 502 });
  return NextResponse.redirect(url, {
    status: 302,
    headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
}
