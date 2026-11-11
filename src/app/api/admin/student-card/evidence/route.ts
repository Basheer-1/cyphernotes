import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
const privateHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'",
  "X-Robots-Tag": "noindex, nofollow",
};
export async function GET(req: Request) {
  await requireAdmin();
  const path = new URL(req.url).searchParams.get("path");
  if (!path || path.length > 180 || !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(path))
    return new Response(null, { status: 404, headers: privateHeaders });
  const db = await createClient();
  const { data: authorizedPath, error } = await db.rpc("admin_card_evidence_path", { p_path: path });
  if (error || authorizedPath !== path)
    return new Response(null, { status: 404, headers: privateHeaders });
  const result = await db.storage.from("student-cards").download(path);
  if (result.error || !result.data)
    return new Response(null, { status: 404, headers: privateHeaders });
  const mime = result.data.type;
  if (!["image/png","image/jpeg","image/webp"].includes(mime))
    return new Response(null, { status: 415, headers: privateHeaders });
  return new Response(result.data, { headers: { ...privateHeaders, "Content-Type": mime } });
}
