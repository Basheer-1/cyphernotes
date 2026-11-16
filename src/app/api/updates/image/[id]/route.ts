import { createClient } from "@/lib/supabase/server";
import { UUID } from "@/lib/notes/validation";

const imageHeaders = {
  "Content-Type": "image/webp",
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; sandbox",
  "Cross-Origin-Resource-Policy": "same-origin",
} as const;

/** Same-origin, authenticated-on-the-server image delivery.
 * The Edge function checks published/archived or draft ownership before issuing
 * a short-lived R2 read URL; the browser never needs to follow an R2 redirect.
 * Do not put draft images or signed URLs into a shared/public cache.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response("Not found", { status: 404 });
  try {
    const db = await createClient();
    const { data, error } = await db.functions.invoke("updates-media", {
      body: { op: "read", id },
    });
    if (error || typeof data?.url !== "string") {
      console.warn("Updates cover read denied or unavailable", { hasError: Boolean(error), id });
      return new Response("Image unavailable", {
        status: 404, headers: { "Cache-Control": "private, no-store" },
      });
    }
    const signed = new URL(data.url);
    const pathPrefix = `/updates/${id}/`;
    if (signed.protocol !== "https:" ||
        !/^[a-f0-9]{32}[.]r2[.]cloudflarestorage[.]com$/i.test(signed.hostname) ||
        !signed.pathname.includes(pathPrefix) ||
        !signed.pathname.endsWith(".webp") ||
        !signed.searchParams.has("X-Amz-Signature")) {
      console.error("Updates cover generated unexpected R2 address", { id });
      return new Response("Invalid image location", { status: 502 });
    }

    // Server-side fetch avoids browser redirect/CORS/header complications.
    // Limit image response to the same 3 MiB enforced at upload.
    const image = await fetch(signed, {
      method: "GET",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
    if (!image.ok) {
      console.error("R2 signed cover fetch failed", { id, status: image.status });
      await image.body?.cancel();
      return new Response("Image temporarily unavailable", {
        status: 502, headers: { "Cache-Control": "no-store" },
      });
    }
    if (!(image.headers.get("content-type") ?? "").toLowerCase().startsWith("image/webp")) {
      await image.body?.cancel();
      console.error("R2 cover content type mismatch", { id });
      return new Response("Invalid image format", { status: 502 });
    }
    const statedLength = Number(image.headers.get("content-length") || 0);
    if (statedLength > 3 * 1024 * 1024) {
      await image.body?.cancel();
      return new Response("Image too large", { status: 502 });
    }
    const bytes = await image.arrayBuffer();
    if (bytes.byteLength < 50 || bytes.byteLength > 3 * 1024 * 1024) {
      return new Response("Invalid image size", { status: 502 });
    }
    return new Response(bytes, { status: 200, headers: imageHeaders });
  } catch (err) {
    console.error("Updates cover delivery failed", {
      id, error: err instanceof Error ? err.name : "unknown",
    });
    return new Response("Image temporarily unavailable", {
      status: 502, headers: { "Cache-Control": "no-store" },
    });
  }
}
