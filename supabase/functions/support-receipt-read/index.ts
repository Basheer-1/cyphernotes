import { createClient } from "npm:@supabase/supabase-js@2.119.0";

const safeHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; sandbox",
  "X-Frame-Options": "DENY",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PATH = /^[0-9a-f-]{36}[.](jpg|png|webp)$/;
const fail = (status: number) =>
  new Response(JSON.stringify({ error: status===401?"Unauthorized":"Receipt unavailable" }), {
    status, headers:{...safeHeaders,"Content-Type":"application/json"},
  });

Deno.serve(async (request: Request) => {
  if (request.method!=="POST") return fail(405);
  const bearer=request.headers.get("authorization")??"";
  if (!bearer.startsWith("Bearer ")) return fail(401);
  const token=bearer.slice(7);
  let id: unknown;
  try { id=(await request.json()).id; } catch { return fail(400); }
  if (typeof id!=="string" || !UUID.test(id)) return fail(400);

  const url=Deno.env.get("SUPABASE_URL");
  const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey=Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !serviceKey || !anonKey) return fail(503);
  const service=createClient(url,serviceKey,{
    auth:{autoRefreshToken:false,persistSession:false},
  });
  // Verifies the actual JWT with Auth (never trust a decoded, unverified claim).
  const {data:{user},error:userError}=await service.auth.getUser(token);
  if (userError || !user) return fail(401);
  const member=createClient(url,anonKey,{
    global:{headers:{Authorization:`Bearer ${token}`}},
    auth:{autoRefreshToken:false,persistSession:false},
  });
  // SECURITY DEFINER RPC verifies admin AND the active student session.
  const {data:path,error:pathError}=await member.rpc("admin_support_proof_path",{p_id:id});
  if (pathError || typeof path!=="string" || !PATH.test(path)) return fail(403);

  // Privileged storage access only after the member's admin authorization.
  const {data:file,error:fileError}=await service.storage.from("support-receipts").download(path);
  if (fileError || !file) return fail(502);
  const bytes=new Uint8Array(await file.arrayBuffer());
  if (bytes.length<2000 || bytes.length>2500000) return fail(502);
  const ext=path.split(".").at(-1);
  const ascii=new TextDecoder("ascii");
  const isValid=ext==="jpg" ?
    bytes[0]===255 && bytes[1]===216 && bytes[2]===255 :
    ext==="png" ?
      [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v) :
      ascii.decode(bytes.slice(0,4))==="RIFF" && ascii.decode(bytes.slice(8,12))==="WEBP";
  if (!isValid) return fail(502);
  const mime=ext==="jpg"?"image/jpeg":ext==="png"?"image/png":"image/webp";
  return new Response(bytes,{headers:{...safeHeaders,"Content-Type":mime,"Content-Disposition":"inline"}});
});
