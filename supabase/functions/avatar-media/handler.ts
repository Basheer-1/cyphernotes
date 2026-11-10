import type { SupabaseClient } from "@supabase/supabase-js";
import { sameSecret } from "../student-auth/policy.ts";
import { readBody } from "../_shared/body.ts";
export type AvatarDeps = {
  brokerKey: string;
  service: SupabaseClient;
  scoped: (token: string) => SupabaseClient;
};
const reply = (status: number) =>
  new Response(JSON.stringify({ ok: status === 200 }), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, no-store",
    },
  });
export function createAvatarHandler(deps: AvatarDeps) {
  return async (req: Request) => {
    if (req.method !== "POST") return reply(405);
    if (
      deps.brokerKey.length < 32 ||
      !(await sameSecret(
        req.headers.get("x-student-broker-key") ?? "",
        deps.brokerKey,
      ))
    )
      return reply(401);
    const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return reply(401);
    try {
      const scoped = deps.scoped(token);
      const {
        data: { user },
        error: authError,
      } = await scoped.auth.getUser();
      if (authError || !user) return reply(401);
      // Live account guard checks the broker-created student grant or legacy staff.
      const account = await scoped.rpc("account_profile");
      if (account.error || !account.data) return reply(403);
      const input = JSON.parse(await readBody(req, 205000));
      if (!["upload", "remove"].includes(input.op)) return reply(400);
      let image: Uint8Array | null = null;
      if (input.op === "upload") {
        if (
          typeof input.image !== "string" ||
          input.image.length > 200000 ||
          !/^[A-Za-z0-9+/]+={0,2}$/.test(input.image)
        )
          return reply(400);
        image = Uint8Array.from(atob(input.image), (c) => c.charCodeAt(0));
        // Only the trusted Next server holds this broker key; it has already decoded,
        // bounded, stripped metadata and re-encoded the image using sharp.
        if (
          image.length > 150000 ||
          image.length < 20 ||
          new TextDecoder().decode(image.slice(0, 4)) !== "RIFF" ||
          new TextDecoder().decode(image.slice(8, 12)) !== "WEBP"
        )
          return reply(400);
      }
      const state = await deps.service.rpc("avatar_change_state", {
        p_user: user.id,
      });
      if (state.error) return reply(503);
      if (!state.data) return reply(429);
      const previous = state.data.path as string | null;
      const path = image ? `${user.id}/${crypto.randomUUID()}.webp` : null;
      if (path && image) {
        const upload = await deps.service.storage
          .from("avatars")
          .upload(path, image, { contentType: "image/webp", upsert: false });
        if (upload.error) return reply(503);
      }
      // Recheck immediately before committing; revoke/logout during processing fails closed.
      const fresh = await scoped.rpc("account_profile");
      if (fresh.error || !fresh.data) {
        if (path) await deps.service.storage.from("avatars").remove([path]);
        return reply(403);
      }
      const saved = await deps.service.rpc("commit_avatar", {
        p_user: user.id,
        p_expected: previous,
        p_path: path,
      });
      if (saved.error || saved.data !== true) {
        if (path) await deps.service.storage.from("avatars").remove([path]);
        return reply(409);
      }
      // Only remove the replaced object after the profile pointer is committed.
      if (previous)
        await deps.service.storage.from("avatars").remove([previous]);
      return reply(200);
    } catch {
      return reply(400);
    }
  };
}
