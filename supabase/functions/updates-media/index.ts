import { createClient } from "npm:@supabase/supabase-js@2.119.0";
import { AwsClient } from "npm:aws4fetch@1.0.20";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const maxBytes = 3 * 1024 * 1024;
const headers = { "Content-Type": "application/json", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
function reply(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers });
}
function config() {
  const account = Deno.env.get("R2_ACCOUNT_ID");
  const bucket = Deno.env.get("R2_MEDIA_BUCKET");
  const accessKeyId = Deno.env.get("R2_ACCESS_KEY_ID");
  const secretAccessKey = Deno.env.get("R2_SECRET_ACCESS_KEY");
  if (!account || !/^[0-9a-f]{32}$/.test(account) || !bucket || !/^[a-z0-9-]{3,63}$/.test(bucket) ||
      !accessKeyId || !secretAccessKey) throw Error("R2 cover storage unavailable");
  return { account, bucket, accessKeyId, secretAccessKey };
}
function storage() {
  const c = config();
  const signer = new AwsClient({ accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey, service: "s3", region: "auto", retries: 0 });
  const address = (path: string) => `https://${c.account}.r2.cloudflarestorage.com/${c.bucket}/${path}`;
  return { signer, address };
}
function validPath(id: string, path: unknown): path is string {
  return typeof path === "string" &&
    new RegExp(`^updates/${id}/[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}[.]webp$`, "i").test(path);
}
async function signedPut(path: string, bytes: number) {
  const { signer, address } = storage();
  const link = new URL(address(path));
  link.searchParams.set("X-Amz-Expires", "60");
  const signedHeaders = { "Content-Type": "image/webp", "Content-Length": String(bytes), "If-None-Match": "*" };
  const signed = await signer.sign(link, { method: "PUT", headers: signedHeaders, aws: { signQuery: true, allHeaders: true } });
  return { url: signed.url, headers: { "Content-Type": "image/webp", "If-None-Match": "*" } };
}
async function signedGet(path: string) {
  const { signer, address } = storage();
  const link = new URL(address(path));
  link.searchParams.set("X-Amz-Expires", "60");
  return (await signer.sign(link, { aws: { signQuery: true } })).url;
}
async function request(path: string, method: string, extraHeaders?: Record<string,string>) {
  const { signer, address } = storage();
  const signed = await signer.sign(address(path), { method, headers: extraHeaders });
  return fetch(signed, { signal: AbortSignal.timeout(20000) });
}
async function info(path: string) {
  const response = await request(path,"HEAD");
  if (response.status === 404) return null;
  if (!response.ok) throw Error("R2 HEAD failed");
  return { size:Number(response.headers.get("content-length")), type:response.headers.get("content-type") ?? "" };
}
async function remove(path: string) {
  const response = await request(path,"DELETE");
  if (!response.ok && response.status !== 404) throw Error("R2 delete failed");
}
function webpDimensions(b: Uint8Array) {
  if (b.length < 30 || String.fromCharCode(...b.slice(0,4)) !== "RIFF" ||
      String.fromCharCode(...b.slice(8,12)) !== "WEBP") return null;
  const tag=String.fromCharCode(...b.slice(12,16));
  let width=0, height=0;
  if (tag==="VP8X") {
    width=1+(b[24]|(b[25]<<8)|(b[26]<<16));
    height=1+(b[27]|(b[28]<<8)|(b[29]<<16));
  } else if (tag==="VP8L" && b[20]===0x2f) {
    width=1+(b[21]|((b[22]&0x3f)<<8));
    height=1+((b[22]>>6)|(b[23]<<2)|((b[24]&0x0f)<<10));
  } else if (tag==="VP8 " && b[23]===0x9d && b[24]===0x01 && b[25]===0x2a) {
    width=(b[26]|(b[27]<<8))&0x3fff;
    height=(b[28]|(b[29]<<8))&0x3fff;
  }
  if (!width || !height || width>2800 || height>2800 || width*height>6400000) return null;
  return { width,height };
}
async function verifyCover(path: string) {
  const head=await info(path);
  if (!head || head.type.split(";")[0] !== "image/webp" ||
      head.size<50 || head.size>maxBytes) throw Error("Uploaded image has invalid size or format");
  const res=await request(path,"GET",{Range:"bytes=0-63"});
  if (res.status!==206 || !res.body) throw Error("Unable to inspect uploaded WebP");
  const prefix=new Uint8Array(await res.arrayBuffer());
  if(prefix.length>64 || !webpDimensions(prefix)) throw Error("Invalid WebP image dimensions");
  return head.size;
}
async function identity(req: Request) {
  const token=req.headers.get("authorization")?.replace(/^Bearer\s+/i,"") ?? "";
  if (!token) return null;
  const { data:{user},error }=await db.auth.getUser(token);
  if (error || !user) return null;
  const scoped=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{
    global:{headers:{Authorization:`Bearer ${token}`}},
    auth:{persistSession:false,autoRefreshToken:false},
  });
  const [staff, editor, verified]=await Promise.all([
    scoped.from("staff_members").select("role,source").eq("user_id",user.id).maybeSingle(),
    scoped.from("updates_editors").select("user_id").eq("user_id",user.id).maybeSingle(),
    scoped.rpc("student_verification_status"),
  ]);
  const verifiedStudent=!verified.error && verified.data?.status==="verified";
  const fullAdmin=staff.data?.role==="admin" && (staff.data.source==="legacy" || verifiedStudent);
  const council=staff.data?.role==="university_admin" && staff.data.source==="legacy";
  const deviceState=council ? await scoped.rpc("my_active_devices") : null;
  const activeCouncil=council && !deviceState?.error && Array.isArray(deviceState?.data) &&
    deviceState.data.some((device: {current?:boolean})=>device.current===true);
  const admin=fullAdmin || activeCouncil;
  return { id:user.id, admin, fullAdmin, editor:Boolean(editor.data) && verifiedStudent };
}
Deno.serve(async (req: Request) => {
  if(req.method!=="POST") return reply({error:"Method not allowed"},405);
  if(Number(req.headers.get("content-length") ?? 0)>2048) return reply({error:"Request too large"},413);
  try {
    const bodyText=await req.text();
    if(bodyText.length>2048) return reply({error:"Request too large"},413);
    const body=JSON.parse(bodyText);
    const {op,id}=body as {op?:string,id?:string};
    if(!uuid.test(id??"") || !["read","ticket","finalize","remove","delete"].includes(op??""))
      return reply({error:"Invalid media request"},400);
    const {data:post,error}=await db.from("university_updates")
      .select("id,author_id,status,deadline_date,cover_path").eq("id",id).maybeSingle();
    if(error || !post) return reply({error:"Update not found"},404);
    const actor=await identity(req);
    const canEdit=Boolean(actor && (actor.admin || (actor.editor && actor.id===post.author_id)));
    // Past deadlines are informative; only explicit archival hides a post.
    const publicVisible=post.status==="published";
    if(op==="read") {
      if(!publicVisible && !(actor?.admin || (actor?.editor && actor.id===post.author_id && post.status==="draft")))
        return reply({error:"Image unavailable"},404);
      if(!post.cover_path || !validPath(id!,post.cover_path))
        return reply({error:"No image attached"},404);
      return reply({url:await signedGet(post.cover_path),expiresIn:60});
    }
    if(!canEdit) return reply({error:"Updates Editor access required"},403);
    if(op==="ticket") {
      if(post.status!=="draft")return reply({error:"Return the update to draft before changing its image"},409);
      const bytes=body.bytes;
      if(!Number.isInteger(bytes) || bytes<50 || bytes>maxBytes)
        return reply({error:"Image must be WebP and under 3 MiB"},400);
      const sinceHour=new Date(Date.now()-3600000).toISOString();
      const sinceDay=new Date(Date.now()-86400000).toISOString();
      const [hour,day]=await Promise.all([
        db.from("update_cover_tickets").select("id",{head:true,count:"exact"})
          .eq("actor_id",actor!.id).gte("created_at",sinceHour),
        db.from("update_cover_tickets").select("id",{head:true,count:"exact"})
          .eq("actor_id",actor!.id).gte("created_at",sinceDay),
      ]);
      if(hour.error || day.error) return reply({error:"Upload quota unavailable"},503);
      if((hour.count??0)>=8 || (day.count??0)>=40)
        return reply({error:"Image upload limit reached. Try again later."},429);
      const path=`updates/${id}/${crypto.randomUUID()}.webp`;
      const ticket=await signedPut(path,bytes);
      const {error:ticketError}=await db.from("update_cover_tickets").insert({
        update_id:id,actor_id:actor!.id,object_path:path,expected_bytes:bytes,
      });
      if(ticketError)return reply({error:"Unable to register private upload"},503);
      return reply({path,...ticket});
    }
    if(op==="finalize") {
      if(post.status!=="draft" || !validPath(id!,body.path))
        return reply({error:"Draft or image path invalid"},409);
      const newPath=body.path as string;
      const {data:ticket,error:ticketError}=await db.from("update_cover_tickets")
        .select("id,expected_bytes").eq("update_id",id).eq("actor_id",actor!.id)
        .eq("object_path",newPath).eq("used",false).maybeSingle();
      if(ticketError || !ticket) return reply({error:"Upload ticket not found or already used"},403);
      const actualBytes=await verifyCover(newPath);
      if(actualBytes!==ticket.expected_bytes)
        return reply({error:"Uploaded image size differs from signed ticket"},409);
      let updateQuery=db.from("university_updates")
        .update({cover_path:newPath}).eq("id",id).eq("status","draft");
      updateQuery=post.cover_path ? updateQuery.eq("cover_path",post.cover_path)
        : updateQuery.is("cover_path",null);
      const {data:updated,error:saveError}=await updateQuery.select("id").maybeSingle();
      if(saveError) {
        console.error("R2 cover metadata save failed", {code:saveError.code, message:saveError.message});
        return reply({error:"The R2 image uploaded, but attaching it to the draft failed. Refresh and retry; contact the admin if it repeats."},409);
      }
      if(!updated) return reply({error:"Draft changed during upload; refresh and retry"},409);
      await db.from("update_cover_tickets").update({used:true}).eq("id",ticket.id);
      if(post.cover_path && post.cover_path!==newPath && validPath(id!,post.cover_path)) {
        try { await remove(post.cover_path); } catch { /* New verified cover is intact; old object may require manual cleanup. */ }
      }
      return reply({ok:true});
    }
    if(op==="remove") {
      if(post.status!=="draft") return reply({error:"Return the update to draft first"},409);
      if(!post.cover_path) return reply({ok:true});
      const {error:resetError}=await db.from("university_updates").update({cover_path:null})
        .eq("id",id).eq("status","draft");
      if(resetError) return reply({error:"Unable to detach cover"},409);
      await remove(post.cover_path);
      return reply({ok:true});
    }
    if(op==="delete") {
      if(!actor?.fullAdmin || post.status!=="archived")
        return reply({error:"Only administrators can permanently delete archived updates"},403);
      const {data:tickets,error:ticketsError}=await db.from("update_cover_tickets")
        .select("object_path").eq("update_id",id).limit(1000);
      if(ticketsError || !tickets) return reply({error:"Unable to inventory attached R2 uploads"},503);
      const paths=new Set<string>(tickets.map(t=>t.object_path));
      if(post.cover_path && validPath(id!,post.cover_path))paths.add(post.cover_path);
      if(paths.size>=1000) return reply({error:"Too many R2 objects for safe deletion; contact admin"},409);
      for(const path of paths)if(validPath(id!,path))await remove(path);
      const {data:deleted,error:deleteError}=await db.from("university_updates")
        .delete().eq("id",id).eq("status","archived").select("id").maybeSingle();
      if(deleteError || !deleted)return reply({error:"Could not delete archived entry"},409);
      return reply({ok:true});
    }
    return reply({error:"Invalid operation"},400);
  } catch {
    return reply({error:"Private R2 cover operation failed; existing update was not published or deleted"},503);
  }
});
