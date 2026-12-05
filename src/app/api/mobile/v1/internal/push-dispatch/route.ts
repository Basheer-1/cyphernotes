import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { buildPublicAnnouncementMessage, buildPushMessage, sendFcmNotification, type PushCategory } from "@/lib/mobile-auth/fcm-delivery";

const responseHeaders = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
const errorResponse = (status: number) =>
  NextResponse.json({ ok: false }, { status, headers: responseHeaders });

type QueueItem = {
  deliveryId: number;
  notificationId: string;
  token: string;
  category: PushCategory;
  title: string;
  body: string;
};

function configuredToken(): string | null {
  const secret = process.env.MOBILE_PUSH_DISPATCH_TOKEN;
  return secret && /^[a-f0-9]{64}$/.test(secret) ? secret : null;
}

function requestAuthorized(request: Request, secret: string): boolean {
  const value = request.headers.get("authorization");
  return value === "Bearer " + secret;
}

/** Staging-only, separately authorized server worker. It never exposes FCM tokens. */
export async function POST(request: Request) {
  if (process.env.MOBILE_PUSH_DELIVERY_ENABLED !== "true") return errorResponse(503);
  const secret = configuredToken();
  if (!secret) return errorResponse(503);
  if (!requestAuthorized(request, secret)) return errorResponse(401);

  const config = getSupabaseConfig();
  if (!config || !process.env.FCM_SERVICE_ACCOUNT_BASE64) return errorResponse(503);
  // The key is public/publishable; the separate random worker token authorizes
  // only two limited Postgres RPCs. Never put a Supabase service-role key here.
  const db = createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await db.rpc("mobile_push_worker_claim", {
    p_secret: secret,
    p_limit: 10,
  });
  if (error || !Array.isArray(data)) return errorResponse(503);

  let sent = 0;
  let failed = 0;
  for (const row of data as QueueItem[]) {
    let result: "sent" | "retry" = "retry";
    try {
      const message = buildPushMessage(row);
      await sendFcmNotification(
        process.env.FCM_SERVICE_ACCOUNT_BASE64,
        message,
      );
      result = "sent";
      sent++;
    } catch {
      // Do not log FCM token, user ID, notification title or OAuth bodies.
      failed++;
    }
    const ack = await db.rpc("mobile_push_worker_complete", {
      p_secret: secret,
      p_delivery: row.deliveryId,
      p_status: result,
      p_token: null,
    });
    if (ack.error || ack.data !== true) return errorResponse(503);
  }
  const announcement = await db.rpc("mobile_public_announcement_claim", { p_secret: secret });
  if (announcement.error) return errorResponse(503);
  if (announcement.data) {
    const { id, title, attempt } = announcement.data;
    let accepted = false;
    try {
      await sendFcmNotification(process.env.FCM_SERVICE_ACCOUNT_BASE64,
        buildPublicAnnouncementMessage(id, title));
      accepted = true;
      sent++;
    } catch {
      failed++;
    }
    const ack = await db.rpc("mobile_public_announcement_complete", {
      p_secret: secret, p_id: id, p_attempt: attempt, p_sent: accepted,
    });
    if (ack.error || ack.data !== true) return errorResponse(503);
  }

  return NextResponse.json(
    { ok: true, processed: data.length + Number(Boolean(announcement.data)), sent, failed },
    { headers: responseHeaders },
  );
}

export async function GET() {
  return errorResponse(405);
}
