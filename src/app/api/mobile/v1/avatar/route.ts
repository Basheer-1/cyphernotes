import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { UUID } from "@/lib/notes/validation";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Vary": "Authorization",
};
export async function GET(request: Request) {
  const match = /^Bearer ([A-Za-z0-9._-]{30,4096})$/.exec(
    request.headers.get("authorization") ?? "",
  );
  if (!match) return new Response(null, { status: 401, headers });
  const config = getSupabaseConfig();
  if (!config) return new Response(null, { status: 503, headers });
  try {
    const db = createClient(config.url, config.key, {
      global: { headers: { Authorization: "Bearer " + match[1] } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: auth, error: authError } = await db.auth.getUser(match[1]);
    if (authError || !auth.user) return new Response(null, { status: 401, headers });
    const { data: grant, error: grantError } = await db.rpc("student_reader_profile");
    if (grantError || typeof grant !== "string" || !grant)
      return new Response(null, { status: 403, headers });
    const { data: profile, error: profileError } = await db.rpc("account_profile");
    if (profileError || !profile || typeof profile.profile_id !== "string" ||
        !UUID.test(profile.profile_id))
      return new Response(null, { status: 404, headers });
    if (!profile.avatar_version) return new Response(null, { status: 404, headers });
    // The same owner/grant protected avatar path resolver used by website.
    const { data: path, error: pathError } = await db.rpc("avatar_location", {
      p_id: profile.profile_id,
    });
    if (pathError || typeof path !== "string")
      return new Response(null, { status: 404, headers });
    const { data: image, error: imageError } = await db.storage
      .from("avatars").download(path);
    if (imageError || !image) return new Response(null, { status: 404, headers });
    if (image.size > 500_000) return new Response(null, { status: 413, headers });
    return new Response(await image.arrayBuffer(), {
      headers: { ...headers, "Content-Type": "image/webp" },
    });
  } catch {
    return NextResponse.json({ error: "Profile image unavailable." },
      { status: 503, headers });
  }
}
