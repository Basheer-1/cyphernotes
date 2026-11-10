import { getReader } from "@/lib/students/access";
import { UUID } from "@/lib/notes/validation";
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'",
};
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response(null, { status: 404, headers });
  const reader = await getReader();
  if (!reader) return new Response(null, { status: 401, headers });
  const { data: path, error } = await reader.db.rpc("avatar_location", {
    p_id: id,
  });
  if (error || typeof path !== "string")
    return new Response(null, { status: 404, headers });
  const { data, error: downloadError } = await reader.db.storage
    .from("avatars")
    .download(path);
  if (downloadError || !data)
    return new Response(null, { status: 404, headers });
  return new Response(data, {
    headers: { ...headers, "Content-Type": "image/webp" },
  });
}
