import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { mobileAuthReady } from "@/lib/mobile-auth/ready";

export const mobileHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Vary": "Authorization",
};

export const mobileJson = (payload: unknown, status = 200) =>
  Response.json(payload, { status, headers: mobileHeaders });

/** Explicitly validate the Supabase session AND RLS-backed reader grant. */
export async function verifiedMobileReader(request: Request) {
  if (!mobileAuthReady()) return null;
  const match = /^Bearer ([A-Za-z0-9._-]{30,4096})$/.exec(
    request.headers.get("authorization") ?? "",
  );
  const config = getSupabaseConfig();
  if (!match || !config) return null;
  const db = createClient(config.url, config.key, {
    global: { headers: { Authorization: `Bearer ${match[1]}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error: authError } = await db.auth.getUser(match[1]);
  if (authError || !user) return null;
  const { data: grant, error: grantError } = await db.rpc("student_reader_profile");
  if (grantError || typeof grant !== "string" || !grant) return null;
  return { db, user, token: match[1] };
}

export function imageMime(bytes: Uint8Array) {
  if (bytes.length >= 4 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
    return { mime: "image/jpeg", ext: "jpg" };
  if (bytes.length >= 8 &&
      [137,80,78,71,13,10,26,10].every((value, index) => bytes[index] === value))
    return { mime: "image/png", ext: "png" };
  if (bytes.length >= 12 &&
      String.fromCharCode(...bytes.slice(0,4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8,12)) === "WEBP")
    return { mime: "image/webp", ext: "webp" };
  return null;
}

export async function smallImage(request: Request, field: string) {
  const declaredSize = Number(request.headers.get("content-length") || "0");
  if (declaredSize > 3_300_000) return null;
  const type = request.headers.get("content-type") ?? "";
  if (!type.startsWith("multipart/form-data;")) return null;
  // Content-Length can be absent or false; enforce the limit as we stream.
  if (!request.body) return null;
  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 3_300_000) {
        await reader.cancel();
        return null;
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const buffer = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    buffer.set(part, offset);
    offset += part.byteLength;
  }
  const parsedRequest = new Request(request.url, {
    method: "POST",
    headers: { "content-type": type },
    body: buffer,
  });
  const form = await parsedRequest.formData();
  const file = form.get(field);
  if (!(file instanceof File) || file.size < 2000 || file.size > 2_500_000)
    return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = imageMime(bytes);
  if (!kind) return null;
  return { form, bytes, kind };
}
