import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; sandbox",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
  "Content-Disposition": "inline",
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PATH = /^[a-f0-9-]{36}[.](jpg|png|webp)$/;
type Kind = "jpg" | "png" | "webp";
const mimes: Record<Kind, string> = {
  jpg: "image/jpeg", png: "image/png", webp: "image/webp",
};
function imageMatches(bytes: Uint8Array, ext: Kind) {
  if (ext === "jpg")
    return bytes.length >= 4 && bytes[0] === 0xff &&
      bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (ext === "png")
    return bytes.length >= 8 &&
      [0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]
        .every((value,i)=>bytes[i]===value);
  return bytes.length >= 12 &&
    new TextDecoder("ascii").decode(bytes.slice(0,4))==="RIFF" &&
    new TextDecoder("ascii").decode(bytes.slice(8,12))==="WEBP";
}
function diagnostic(stage:string,code:string) {
  // Never log receipt contents, donor identity, phone or object path.
  console.error(JSON.stringify({event:"admin_support_receipt_view_failed",stage,code}));
}
function unavailable() {
  return new Response("The private receipt could not be loaded. Please refresh the admin page or contact the site team.",{
    status:502,headers:{"Content-Type":"text/plain; charset=utf-8",...headers},
  });
}
export async function GET(_request: Request, { params }: {params: Promise<{id:string}>}) {
  // This route is never exposed to a guest or a non-admin staff member.
  await requireAdmin();
  const id=(await params).id;
  if (!UUID.test(id)) return new Response(null,{status:404,headers});
  const db=await createClient();
  const {data:path,error}=await db.rpc("admin_support_proof_path",{p_id:id});
  if (error) {
    diagnostic("proof-lookup",error.code??"rpc-error");
    return unavailable();
  }
  if (typeof path!=="string" || !PATH.test(path)) {
    diagnostic("proof-path",path?"invalid":"empty");
    return new Response(null,{status:404,headers});
  }
  const ext=path.split(".").at(-1) as Kind;
  const bucket=db.storage.from("support-receipts");
  let blob: Blob | null = null;
  const result=await bucket.download(path);
  if (!result.error && result.data) blob=result.data;
  else {
    diagnostic("authenticated-download",result.error?.name??"empty");
    // A privileged storage fallback validates the real admin JWT and
    // active session via an Edge Function before using a service credential.
    const {data:{session}}=await db.auth.getSession();
    const config=getSupabaseConfig();
    if (session?.access_token && config) {
      try {
        const response=await fetch(`${config.url}/functions/v1/support-receipt-read`,{
          method:"POST",
          headers:{"Content-Type":"application/json",apikey:config.key,
            Authorization:`Bearer ${session.access_token}`},
          body:JSON.stringify({id}),cache:"no-store",redirect:"error",
        });
        if(response.ok && response.headers.get("content-type")?.startsWith("image/"))
          blob=await response.blob();
        else diagnostic("edge-read",String(response.status));
      } catch { diagnostic("edge-read","network"); }
    } else diagnostic("edge-read","missing-session");

    if (!blob) {
      // Final fallback: a short-lived signed URL, fetched server-side so its
      // token is never exposed to the browser or included in donor records.
      const signed=await bucket.createSignedUrl(path,30);
      if (signed.error || !signed.data?.signedUrl) {
        diagnostic("signed-url",signed.error?.name??"empty");
        return unavailable();
      }
      try {
        const response=await fetch(signed.data.signedUrl,{
          cache:"no-store",redirect:"error",
        });
        if (!response.ok) {
          diagnostic("signed-fetch",String(response.status));
          return unavailable();
        }
        blob=await response.blob();
      } catch {
        diagnostic("signed-fetch","network");
        return unavailable();
      }
    }
  }
  if (!blob) return unavailable();
  const bytes=new Uint8Array(await blob.arrayBuffer());
  if (bytes.length<2000 || bytes.length>2500000 || !imageMatches(bytes,ext)) {
    diagnostic("proof-content","invalid-image");
    return unavailable();
  }
  return new Response(bytes,{headers:{...headers,"Content-Type":mimes[ext]}});
}
