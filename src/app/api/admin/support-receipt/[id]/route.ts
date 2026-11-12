import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; sandbox",
  "X-Robots-Tag": "noindex, nofollow",
  "Content-Disposition": "inline",
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function GET(_request: Request, { params }: {params: Promise<{id:string}>}) {
  await requireAdmin();
  const id = (await params).id;
  if (!UUID.test(id)) return new Response(null, {status:404,headers});
  const db = await createClient();
  const {data:path,error} = await db.rpc("admin_support_proof_path", {p_id:id});
  if (error || typeof path!=="string" || !/^[a-f0-9-]{36}[.](jpg|png|webp)$/.test(path))
    return new Response(null, {status:404,headers});
  const result = await db.storage.from("support-receipts").download(path);
  if (result.error || !result.data) return new Response(null, {status:404,headers});
  const mime = result.data.type;
  if (!["image/png","image/jpeg","image/webp"].includes(mime))
    return new Response(null, {status:415,headers});
  return new Response(result.data, {headers:{...headers,"Content-Type":mime}});
}
