import { mobileJson, smallImage, verifiedMobileReader } from "@/lib/mobile-auth/native-forms";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { normalizeAvatar } from "@/lib/contributors/image";

/** Native profile picture actions use the same private avatar-media broker
 * and image normalization pipeline as the website. */
export async function POST(request: Request) {
  try {
    const reader = await verifiedMobileReader(request);
    if (!reader) return mobileJson({ error: "Sign-in required." }, 401);
    const config = getSupabaseConfig();
    const brokerKey = process.env.STUDENT_BROKER_KEY;
    if (!config || !brokerKey || brokerKey.length < 32)
      return mobileJson({ error: "Profile photos unavailable." }, 503);
    const action = new URL(request.url).searchParams.get("action");
    if (action !== "upload" && action !== "remove")
      return mobileJson({ error: "Invalid photo action." }, 400);
    let image: string | undefined;
    if (action === "upload") {
      const input = await smallImage(request, "photo");
      if (!input || input.bytes.length > 2 * 1024 * 1024)
        return mobileJson({ error: "Choose a still image under 2 MB." }, 400);
      try {
        image = (await normalizeAvatar(input.bytes, input.kind.mime))
          .toString("base64");
      } catch {
        return mobileJson({ error: "Invalid photo. Use a still JPG, PNG or WebP." }, 400);
      }
    }
    const response = await fetch(config.url + "/functions/v1/avatar-media", {
      method: "POST",
      headers: {
        apikey: config.key, Authorization: "Bearer " + reader.token,
        "Content-Type": "application/json",
        "x-student-broker-key": brokerKey,
      },
      body: JSON.stringify({ op: action, ...(image ? { image } : {}) }),
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok)
      return mobileJson({ error: "Unable to update photo." },
        response.status === 429 ? 429 : 503);
    return mobileJson({ ok: true });
  } catch { return mobileJson({ error: "Profile photo unavailable." }, 503); }
}
