import { createSign } from "node:crypto";

const oauthScope = "https://www.googleapis.com/auth/firebase.messaging";
const tokenUri = "https://oauth2.googleapis.com/token";
const projectId = "smiunotes";
export type PushCategory = "updates" | "account" | "verification" | "contributor" | "admin" | "community" | "support";

type Credentials = {
  project_id: string;
  client_email: string;
  private_key: string;
};

export function parseFcmCredentials(encoded: string | undefined): Credentials {
  if (!encoded || encoded.length > 20000) {
    throw new Error("Server-side FCM credentials are missing.");
  }
  let input: unknown;
  try {
    input = JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
  } catch {
    throw new Error("Invalid server-side FCM credentials.");
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Invalid server-side FCM credentials.");
  }
  const cred = input as Record<string, unknown>;
  if (cred.project_id !== projectId || typeof cred.private_key !== "string" ||
      !cred.private_key.startsWith(("-----BEGIN " + "PRIVATE KEY-----")) ||
      typeof cred.client_email !== "string" ||
      !/^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.iam\.gserviceaccount\.com$/.test(cred.client_email)) {
    throw new Error("FCM service account does not match this project.");
  }
  return {
    project_id: projectId,
    client_email: cred.client_email,
    private_key: cred.private_key,
  };
}

function jwtAssertion(credentials: Credentials, nowSeconds: number): string {
  const encode = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const unsigned = [
    encode({ alg: "RS256", typ: "JWT" }),
    encode({
      iss: credentials.client_email,
      sub: credentials.client_email,
      aud: tokenUri,
      scope: oauthScope,
      iat: nowSeconds,
      exp: nowSeconds + 3300,
    }),
  ].join(".");
  const signature = createSign("RSA-SHA256")
    .update(unsigned).end().sign(credentials.private_key, "base64url");
  return unsigned + "." + signature;
}

/** Server-only OAuth; no credential, device token or response bodies in logs. */
export async function fcmAccessToken(
  encoded: string | undefined,
  request: typeof fetch = fetch,
): Promise<string> {
  const credentials = parseFcmCredentials(encoded);
  const assertion = jwtAssertion(credentials, Math.floor(Date.now() / 1000));
  const response = await request(tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("FCM OAuth unavailable.");
  const data: unknown = await response.json();
  if (!data || typeof data !== "object" ||
      typeof (data as Record<string, unknown>).access_token !== "string") {
    throw new Error("FCM OAuth response invalid.");
  }
  const value = (data as {access_token: string}).access_token;
  if (value.length < 20 || value.length > 4096) {
    throw new Error("FCM OAuth response invalid.");
  }
  return value;
}

export function buildPushMessage(input: {
  token: string;
  category: PushCategory;
  title: string;
  body: string;
  notificationId: string;
}) {
  if (!(["updates", "account", "verification", "contributor", "admin", "community", "support"] as string[]).includes(input.category) ||
      !/^[A-Za-z0-9:_-]{30,4096}$/.test(input.token) ||
      !/^[0-9a-f-]{36}$/i.test(input.notificationId) ||
      !input.title.trim() || input.title.length > 100 ||
      !input.body.trim() || input.body.length > 240 ||
      /[\x00-\x1f\x7f]/.test(input.title + input.body)) {
    throw new Error("Invalid mobile push payload.");
  }
  // Do not include notes-published broadcast category.
  return {
    message: {
      token: input.token,
      notification: { title: input.title, body: input.body },
      data: {
        category: input.category,
        notificationId: input.notificationId,
      },
      android: {
        priority: "normal" as const,
        notification: { channel_id: "smiunotes_alerts" },
      },
    },
  };
}

export function buildPublicAnnouncementMessage(id: string, title: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id) || !title.trim() || title.length > 180 ||
      /[\x00-\x1f\x7f]/.test(title)) {
    throw new Error("Invalid public announcement payload.");
  }
  return {
    message: {
      topic: "smiunotes_guest_announcements_v1",
      notification: { title: "New university announcement", body: title },
      data: { category: "public_announcement", notificationId: id },
      android: { priority: "normal" as const,
        notification: { channel_id: "smiunotes_public_announcements", tag: id } },
    },
  };
}

/** Intended only for an authenticated, server-side dispatch worker. */
export async function sendFcmNotification(
  encodedServiceAccount: string | undefined,
  message: ReturnType<typeof buildPushMessage> | ReturnType<typeof buildPublicAnnouncementMessage>,
  request: typeof fetch = fetch,
): Promise<void> {
  if (process.env.MOBILE_PUSH_DELIVERY_ENABLED !== "true") {
    throw new Error("Push delivery is not approved.");
  }
  const oauth = await fcmAccessToken(encodedServiceAccount, request);
  const response = await request(
    "https://fcm.googleapis.com/v1/projects/smiunotes/messages:send",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + oauth,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(message),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!response.ok) throw new Error("FCM delivery unavailable.");
}
