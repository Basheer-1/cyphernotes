import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { UUID } from "@/lib/notes/validation";
const headers = { "Cache-Control":"private, no-store", "X-Content-Type-Options":"nosniff",
  "Content-Security-Policy":"default-src 'none'", "X-Robots-Tag":"noindex, nofollow" };
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}) {
 await requireAdmin();
 const {id} = await params;
 if (!UUID.test(id)) return new Response(null,{status:404,headers});
 const db = await createClient();
 const {data:path,error} = await db.rpc("admin_card_path",{p_user:id});
 if (error || typeof path !== "string" || !path.startsWith(id + "/"))
   return new Response(null,{status:404,headers});
 const {data:file,error:down} = await db.storage.from("student-cards").download(path);
 if (down || !file) return new Response(null,{status:404,headers});
 const bytes = new Uint8Array(await file.arrayBuffer());
 const contentType = path.endsWith(".png") ? "image/png" : path.endsWith(".webp") ? "image/webp" : "image/jpeg";
 return new NextResponse(bytes,{headers:{...headers,"Content-Type":contentType}});
}
