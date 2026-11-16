import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.119.0";

type Delivery = {
  notification_id: string;
  subscription_id: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  title: string; body: string; href: string;
};
const projectUrl = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const db = createClient(projectUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed",{status:405});
  const token = req.headers.get("x-push-dispatch-token") ?? "";
  if (!token || token.length > 150) return new Response("Unauthorized",{status:401});
  const {data: authorized,error:authError} = await db.rpc("web_push_worker_auth",{p_token:token});
  if (authError || authorized !== true) return new Response("Unauthorized",{status:401});
  const {data: config,error:configError} = await db.rpc("web_push_worker_config");
  if (configError || !config?.private_key || !config?.public_key) {
    console.error("Push worker missing VAPID configuration");
    return new Response("Push not configured",{status:503});
  }
  webpush.setVapidDetails(config.subject,config.public_key,config.private_key);
  const {data: items,error:batchError} = await db.rpc("web_push_claim_batch");
  if(batchError || !Array.isArray(items)) {
    console.error("Push worker could not claim delivery batch");
    return new Response("Queue unavailable",{status:503});
  }
  let sent=0,failed=0;
  for(let idx=0;idx<items.length;idx+=8) {
    const slice=(items as Delivery[]).slice(idx,idx+8);
    await Promise.all(slice.map(async item=>{
      let status="retry";
      try {
        const path=typeof item.href==="string" && /^\/(?!\/)[\w/-]{1,190}$/.test(item.href)
          ? item.href : "/notifications";
        await webpush.sendNotification(
          {endpoint:item.endpoint,keys:item.keys},
          JSON.stringify({title:item.title,body:item.body,url:path}),
          {TTL:86400,urgency:"normal"},
        );
        status="sent";sent++;
      } catch(err) {
        const code=err && typeof err==="object" && "statusCode" in err
          ? Number(err.statusCode) : 0;
        status=code===404 || code===410 ? "gone" : "retry";
        failed++;
        // Never log subscription endpoint, encryption keys or private content.
        console.warn("Push send rejected",{status:code||"transport"});
      }
      const {error} = await db.rpc("web_push_complete",{
        p_notification:item.notification_id,
        p_subscription:item.subscription_id,p_status:status,
      });
      if(error) console.error("Failed to acknowledge a push delivery");
    }));
  }
  return Response.json({processed:items.length,sent,failed});
});