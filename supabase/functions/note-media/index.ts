import { readBody } from "../_shared/body.ts";
import { createClient } from "@supabase/supabase-js";
import {
  TTL,
  UUID,
  canRead,
  webpDimensions,
  MAX_PAGES,
  MAX_PAGE_BYTES,
  MAX_TOTAL_BYTES,
} from "./policy.ts";

// The only privileged client lives inside Supabase's server environment.
// Every read requires a live student grant or current staff membership; originals never go to readers.
const url = Deno.env.get("SUPABASE_URL")!;
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const headers = {
  "Content-Type": "application/json",
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, ...(status === 429 ? { "Retry-After": "60" } : {}) },
  });
Deno.serve(async (req: Request) => {
  let verifying: string | null = null;
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  if (Number(req.headers.get("content-length") ?? 0) > 2048)
    return reply({ error: "Request too large" }, 413);
  try {
    const text = await readBody(req, 2048);
    if (text.length > 2048) return reply({ error: "Request too large" }, 413);
    const { op, id, page, renderId } = JSON.parse(text);
    if (
      !UUID.test(id ?? "") ||
      ![
        "manifest",
        "page",
        "finalize",
        "publish",
        "unpublish",
        "reset",
      ].includes(op)
    )
      return reply({ error: "Invalid request" }, 400);
    let actor: { id: string; role: string } | null = null;
    const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (token) {
      const {
        data: { user },
      } = await db.auth.getUser(token);
      if (user) {
        const scoped = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
          global: { headers: { Authorization: `Bearer ${token}` } },
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data: member } = await scoped
          .from("staff_members")
          .select("role")
          .eq("user_id", user.id)
          .maybeSingle();
        if (member && ["admin", "contributor"].includes(member.role))
          actor = { id: user.id, role: member.role };
        else {
          const { data: name, error } = await scoped.rpc(
            "student_reader_profile",
          );
          if (!error && typeof name === "string" && name)
            actor = { id: user.id, role: "student" };
        }
      }
    }
    if (!actor && !["manifest", "page"].includes(op))
      return reply({ error: "Verification required" }, 401);
    if (op === "manifest" || op === "page") {
      const { data: allowed, error: limitError } = await db.rpc(
        "consume_viewer_budget",
        { p_note_id: id, p_operation: op },
      );
      if (limitError)
        return reply({ error: "Reader temporarily unavailable" }, 503);
      if (!allowed)
        return reply({ error: "Reader request limit reached" }, 429);
    }
    const { data: note } = await db
      .from("notes")
      .select("id,title,description,status,contributor_id,active_render_id")
      .eq("id", id)
      .maybeSingle();
    if (!note || !canRead(note, actor) ||
        ((op === "manifest" || op === "page") && note.status === "published" && !note.active_render_id))
      return reply({ error: "Note not found" }, 404);
    const { data: render } = await db
      .from("note_renders")
      .select("id,page_count,state,original_sha256")
      .eq("note_id", id)
      .maybeSingle();
    if (op === "manifest" || op === "page") {
      // Published reads pin the active immutable version. Staff may preview their draft version.
      if (
        !render ||
        render.state !== "ready" ||
        (note.status === "published" && note.active_render_id !== render.id)
      )
        return reply({ error: "Pages not available" }, 404);
      if (op === "manifest") {
        const { data: pages, error } = await db
          .from("note_pages")
          .select("page_number,width,height")
          .eq("render_id", render.id)
          .order("page_number");
        if (error || pages?.length !== render.page_count)
          return reply({ error: "Pages not available" }, 404);
        return reply({
          title: note.title,
          description: note.description,
          pageCount: render.page_count,
          pages,
        });
      }
      if (!Number.isInteger(page) || page < 1 || page > render.page_count)
        return reply({ error: "Page not found" }, 404);
      const path = `${id}/${render.id}/${page}.webp`;
      const { data, error } = await db.storage
        .from("note-pages")
        .createSignedUrl(path, TTL);
      return error || !data
        ? reply({ error: "Page not available" }, 404)
        : reply({ url: data.signedUrl, expiresIn: TTL });
    }
    // Every mutation verifies the real user and current database role inside this function.
    if (
      !actor ||
      !["admin", "contributor"].includes(actor.role) ||
      (actor.role !== "admin" && actor.id !== note.contributor_id)
    )
      return reply({ error: "Staff access required" }, 403);
    if (op === "unpublish") {
      if (actor.role !== "admin")
        return reply({ error: "Admin access required" }, 403);
      const { error } = await db
        .from("notes")
        .update({ status: "draft", active_render_id: null })
        .eq("id", id);
      return error
        ? reply({ error: "Unable to unpublish" }, 409)
        : reply({ ok: true });
    }
    if (note.status !== "draft")
      return reply({ error: "Unpublish before changing files" }, 409);
    if (op === "reset") {
      if (render) {
        const claim = await db.rpc("claim_media_change", {
          p_note_id: id,
          p_operation: "reset",
        });
        if (claim.error)
          return reply(
            { error: "Conversion is busy. Retry in a few minutes." },
            409,
          );
        const { data: pages, error } = await db
          .from("note_pages")
          .select("object_path")
          .eq("render_id", render.id);
        if (error) return reply({ error: "Unable to reset" }, 409);
        if (pages?.length) {
          const { error: remove } = await db.storage
            .from("note-pages")
            .remove(pages.map((p) => p.object_path));
          if (remove)
            return reply({ error: "Unable to remove staged pages" }, 409);
        }
        const { error: remove } = await db
          .from("note_renders")
          .delete()
          .eq("id", render.id);
        if (remove) return reply({ error: "Unable to reset" }, 409);
      }
      return reply({ ok: true });
    }
    if (!render) return reply({ error: "Convert the PDF first" }, 409);
    if (["publish", "finalize"].includes(op) && renderId !== render.id)
      return reply(
        { error: "Conversion changed; refresh and review again" },
        409,
      );
    if (op === "publish") {
      if (actor.role !== "admin")
        return reply({ error: "Admin access required" }, 403);
      if (render.state !== "ready")
        return reply({ error: "Verify every page first" }, 409);
      const { data: pages } = await db
        .from("note_pages")
        .select("object_path")
        .eq("render_id", render.id);
      if (!pages || pages.length !== render.page_count)
        return reply({ error: "Incomplete page set" }, 409);
      for (const p of pages) {
        const check = await db.storage.from("note-pages").info(p.object_path);
        if (check.error) return reply({ error: "A page is missing" }, 409);
      }
      const { data: currentRole } = await db
        .from("staff_members")
        .select("role")
        .eq("user_id", actor.id)
        .maybeSingle();
      if (currentRole?.role !== "admin")
        return reply({ error: "Administrator access required" }, 403);
      const { error } = await db.rpc("publish_verified_note", {
        p_note_id: id,
        p_render_id: render.id,
      });
      return error
        ? reply({ error: "Unable to publish" }, 409)
        : reply({ ok: true });
    }
    if (render.state === "ready") return reply({ ok: true });
    const claim = await db.rpc("claim_media_change", {
      p_note_id: id,
      p_operation: "verify",
    });
    if (claim.error)
      return reply(
        {
          error: "Conversion is busy; reset after five minutes if interrupted",
        },
        409,
      );
    verifying = render.id;
    const { data: pages, error } = await db
      .from("note_pages")
      .select("page_number,object_path")
      .eq("render_id", render.id)
      .order("page_number");
    if (
      error ||
      !pages ||
      pages.length !== render.page_count ||
      render.page_count > MAX_PAGES ||
      pages.some((p, i) => p.page_number !== i + 1)
    )
      return reply({ error: "Incomplete page set" }, 409);
    // Bind the conversion to the stored original. No PDF ever leaves this privileged path.
    const { data: original, error: pdfError } = await db.storage
      .from("notes")
      .download(`${id}/document.pdf`);
    if (pdfError || !original || original.size > 20971520)
      return reply({ error: "Original unavailable" }, 409);
    const sha = Array.from(
      new Uint8Array(
        await crypto.subtle.digest("SHA-256", await original.arrayBuffer()),
      ),
      (b) => b.toString(16).padStart(2, "0"),
    ).join("");
    if (sha !== render.original_sha256)
      return reply({ error: "Original changed; reset and convert again" }, 409);
    let total = 0;
    const verified = [];
    for (const p of pages) {
      const info = await db.storage.from("note-pages").info(p.object_path);
      if (
        info.error ||
        !info.data.size ||
        info.data.size > MAX_PAGE_BYTES ||
        info.data.contentType !== "image/webp"
      )
        return reply({ error: "Missing or invalid page image" }, 409);
      total += info.data.size;
      if (total > MAX_TOTAL_BYTES)
        return reply({ error: "Converted pages exceed the 24 MiB limit" }, 409);
      const target = `${url}/storage/v1/object/authenticated/note-pages/${p.object_path.split("/").map(encodeURIComponent).join("/")}`;
      const response = await fetch(target, {
        headers: {
          Authorization: `Bearer ${key}`,
          apikey: key,
          Range: "bytes=0-63",
        },
      });
      if (!response.ok)
        return reply({ error: "Page verification failed" }, 409);
      const dimensions = webpDimensions(
        new Uint8Array(await response.arrayBuffer()),
      );
      if (!dimensions) return reply({ error: "Invalid WebP dimensions" }, 409);
      verified.push({
        render_id: render.id,
        note_id: id,
        page_number: p.page_number,
        object_path: p.object_path,
        ...dimensions,
        size_bytes: info.data.size,
      });
    }
    const written = await db
      .from("note_pages")
      .upsert(verified, { onConflict: "render_id,page_number" });
    if (written.error) return reply({ error: "Page verification failed" }, 409);
    const { error: seal } = await db
      .from("note_renders")
      .update({ state: "ready", total_bytes: total })
      .eq("id", render.id)
      .eq("state", "verifying");
    return seal
      ? reply({ error: "Unable to seal conversion" }, 409)
      : reply({ ok: true });
  } catch (error) {
    return reply(
      { error: "Unable to process this request" },
      error instanceof Error && error.message === "body_limit" ? 413 : 400,
    );
  } finally {
    if (verifying)
      await db
        .from("note_renders")
        .update({ state: "uploading", locked_at: null })
        .eq("id", verifying)
        .eq("state", "verifying");
  }
});
