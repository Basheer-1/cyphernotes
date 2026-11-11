import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { studentId } from "../../../../../../supabase/functions/student-auth/policy";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'",
  "X-Robots-Tag": "noindex, nofollow",
};
export async function GET(_req: Request, { params }: {params: Promise<{id:string}>}) {
  await requireAdmin();
  const id = studentId((await params).id);
  if (!id) return new Response(null,{status:404,headers});
  const db = await createClient();
  const { data: path, error } = await db.rpc("admin_student_card_path", { p_student_id: id });
  if (error || typeof path !== "string" || !path) return new Response(null,{status:404,headers});
  const result = await db.storage.from("student-cards").download(path);
  if (result.error || !result.data) return new Response(null,{status:404,headers});
  const mime = result.data.type;
  if (!["image/png","image/jpeg","image/webp"].includes(mime))
    return new Response(null,{status:415,headers});
  return new Response(result.data,{headers:{...headers,"Content-Type":mime}});
}
