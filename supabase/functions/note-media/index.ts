import { readBody } from "../_shared/body.ts";
import { createClient } from "@supabase/supabase-js";
import { mediaStores } from "./storage.ts";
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
/** Diagnostic capabilities are short lived and valid only for random test
 * objects. HMAC prevents callers from targeting arbitrary R2 note keys. */
const browserProbeText = "%PDF-1.4\n%SMIUNotes-browser-R2-probe\n%%EOF\n";
const browserProbeBytes = new TextEncoder().encode(browserProbeText);
async function probeSignature(id: string, expiry: number) {
  const secret = Deno.env.get("R2_SECRET_ACCESS_KEY");
  if (!secret) throw Error("R2 not configured");
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`r2-browser-probe:${id}:${expiry}`));
  return Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, "0")).join("");
}
async function validBrowserProbe(id: string, expiry: unknown, proof: unknown) {
  if (!UUID.test(id) || !Number.isSafeInteger(expiry) ||
      (expiry as number) < Date.now() || (expiry as number) > Date.now() + 120000 ||
      typeof proof !== "string" || !/^[0-9a-f]{64}$/.test(proof)) return false;
  const actual = await probeSignature(id, expiry as number);
  let diff = 0;
  for (let i = 0; i < 64; i++) diff |= actual.charCodeAt(i) ^ proof.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  let verifying: string | null = null;
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  if (Number(req.headers.get("content-length") ?? 0) > 2048)
    return reply({ error: "Request too large" }, 413);
  try {
    const text = await readBody(req, 2048);
    if (text.length > 2048) return reply({ error: "Request too large" }, 413);
    const { op, id, page, renderId, bytes, expiry, proof } = JSON.parse(text);
    if (
      (!["storage-status", "r2-probe", "r2-browser-ticket"].includes(op) && !UUID.test(id ?? "")) ||
      ![
        "manifest",
        "page",
        "finalize",
        "publish",
        "unpublish",
        "reset",
        "storage-status", "r2-probe", "r2-browser-ticket", "r2-browser-inspect", "r2-browser-finish", "copy-to-r2", "verify-r2", "r2-reader-canary", "original-info", "original",
        "upload-original", "verify-original", "remove-original", "upload-page",
      ].includes(op)
    )
      return reply({ error: "Invalid request" }, 400);
    let actor: { id: string; role: string } | null = null;
    let verifiedStudent = false;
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
        // Checked against the live approved Student Card record, never user-controlled JWT metadata.
        // A contributor/admin role alone is NOT enough to open sensitive published notes.
        const { data: verified, error: verifyError } =
          await scoped.rpc("can_read_sensitive_notes");
        verifiedStudent = !verifyError && verified === true;
        const { data: member } = await scoped
          .from("staff_members")
          .select("role")
          .eq("user_id", user.id)
          .maybeSingle();
        // Council tokens must also have a live Auth session. Membership alone
        // cannot reactivate a session that was revoked in Active Devices.
        const councilSession = member?.role === "university_admin"
          ? await scoped.rpc("my_active_devices") : null;
        const councilSessionActive = member?.role !== "university_admin" ||
          (!councilSession?.error && Array.isArray(councilSession?.data) &&
            councilSession.data.some((device: { current?: boolean }) => device.current === true));
        if (member && councilSessionActive &&
            ["admin", "university_admin", "contributor"].includes(member.role))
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
    const stores = mediaStores(db, name => Deno.env.get(name));
    const store = stores.active;
    if (op === "storage-status") {
      if (actor?.role !== "admin") return reply({ error: "Admin access required" }, 403);
      return reply({ provider: store.provider, r2Configured: Boolean(stores.r2) });
    }
    if (["r2-browser-ticket", "r2-browser-inspect", "r2-browser-finish"].includes(op)) {
      if (actor?.role !== "admin") return reply({ error: "Admin access required" }, 403);
      if (store.provider !== "supabase")
        return reply({ error: "Keep Supabase as primary during R2 testing" }, 409);
      if (!stores.r2) return reply({ error: "R2 credentials not available" }, 409);
      if (op === "r2-browser-ticket") {
        const testId = crypto.randomUUID();
        const testPath = `${testId}/document.pdf`;
        const expiryTime = Date.now() + 120000;
        // Never use a real note ID or overwrite any existing test object.
        const [note, existing] = await Promise.all([
          db.from("notes").select("id").eq("id", testId).maybeSingle(),
          stores.r2.info("notes", testPath),
        ]);
        if (note.error || note.data || existing)
          return reply({ error: "Unable to allocate isolated test object" }, 409);
        const ticket = await stores.r2.ticket("notes", testPath, browserProbeBytes.length);
        if (ticket.provider !== "r2") return reply({ error: "R2 ticket unavailable" }, 503);
        return reply({
          ...ticket,
          id: testId,
          expiry: expiryTime,
          proof: await probeSignature(testId, expiryTime),
        });
      }
      if (!await validBrowserProbe(id, expiry, proof))
        return reply({ error: "Expired or invalid diagnostic capability" }, 403);
      const testPath = `${id}/document.pdf`;
      const note = await db.from("notes").select("id").eq("id", id).maybeSingle();
      if (note.error || note.data) return reply({ error: "A real note cannot be used for testing" }, 409);
      if (op === "r2-browser-inspect") {
        const info = await stores.r2.info("notes", testPath);
        if (!info || info.size !== browserProbeBytes.length || info.contentType !== "application/pdf")
          return reply({ error: "Browser PUT did not create expected object" }, 409);
        const url = await stores.r2.signedRead("notes", testPath, TTL);
        return reply({ url });
      }
      // Clean up even when the client failed an earlier step; only a signed,
      // randomly created diagnostic path can be used here.
      let verified = false;
      let cleanupError = false;
      try {
        const actual = await stores.r2.read("notes", testPath, 1024);
        const [expectedHash, actualHash] = await Promise.all(
          [browserProbeBytes, actual].map(value => crypto.subtle.digest("SHA-256", value as BufferSource)),
        );
        verified = new Uint8Array(expectedHash).every((value, index) =>
          value === new Uint8Array(actualHash)[index]);
      } catch { /* Browser upload might have failed; cleanup still required. */ }
      try {
        await stores.r2.remove("notes", [testPath]);
        if (await stores.r2.info("notes", testPath)) cleanupError = true;
      } catch { cleanupError = true; }
      if (cleanupError) return reply({ error: "R2 diagnostic cleanup failed", deleted: false }, 503);
      return reply({ verified, deleted: true, provider: "supabase" });
    }
    if (op === "r2-probe") {
      if (actor?.role !== "admin") return reply({ error: "Admin access required" }, 403);
      if (store.provider !== "supabase")
        return reply({ error: "Diagnostic only permitted while Supabase remains primary" }, 409);
      if (!stores.r2) return reply({ error: "R2 credentials not configured or incomplete" }, 409);
      // Synthetic, one-off object. No note IDs, student data or database rows touched.
      const path = `${crypto.randomUUID()}/document.pdf`;
      const sample = new TextEncoder().encode("%PDF-1.4\\n%SMIUNotes-R2-connection-test\\n%%EOF\\n");
      let inserted = false;
      let verified = false;
      let stage = "write";
      let failure: string | null = null;
      try {
        await stores.r2.putIfAbsent("notes", path, sample);
        inserted = true;
        stage = "head";
        const info = await stores.r2.info("notes", path);
        if (!info || info.size !== sample.byteLength || info.contentType !== "application/pdf")
          throw Error("R2 metadata did not match");
        stage = "read";
        const actual = await stores.r2.read("notes", path, 1024);
        const [expectedHash, actualHash] = await Promise.all(
          [sample, actual].map(bytes => crypto.subtle.digest("SHA-256", bytes as BufferSource)),
        );
        if (new Uint8Array(expectedHash).some((byte, index) =>
          byte !== new Uint8Array(actualHash)[index]))
          throw Error("R2 checksum mismatch");
        verified = true;
        stage = "signed-read";
        const signed = await stores.r2.signedRead("notes", path, TTL);
        if (!signed.startsWith("https://") || !signed.includes("X-Amz-"))
          throw Error("Could not sign a private R2 read");
      } catch {
        failure = "R2 test failed at " + stage +
          ". Check bucket credentials, endpoint and R2 permissions.";
      } finally {
        if (inserted) {
          try {
            stage = "cleanup";
            await stores.r2.remove("notes", [path]);
            const residual = await stores.r2.info("notes", path);
            if (residual) throw Error("Temporary probe object still exists");
          } catch {
            failure = "R2 test cleanup failed. Check Object Delete permission and temporary R2 test objects.";
          }
        }
      }
      if (failure) return reply({ ok: false, error: failure, temporaryObjectDeleted: inserted && stage === "cleanup" && !failure.includes("cleanup failed") }, 503);
      return reply({ ok: verified, provider: "supabase", r2WriteReadChecksum: verified,
        signedReadGenerated: true, temporaryObjectDeleted: true });
    }
    const { data: note } = await db
      .from("notes")
      .select("id,title,description,status,is_sensitive,contributor_id,active_render_id,updated_at")
      .eq("id", id)
      .maybeSingle();
    if (!note || !canRead(note, actor, verifiedStudent) ||
        ((op === "manifest" || op === "page") && note.status === "published" && !note.active_render_id))
      return reply({ error: "Note not found" }, 404);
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
    const { data: render } = await db
      .from("note_renders")
      .select("id,page_count,state,original_sha256")
      .eq("note_id", id)
      .maybeSingle();
    if (op === "r2-reader-canary") {
      if (actor?.role !== "admin") return reply({ error: "Admin access required" }, 403);
      if (store.provider !== "supabase" || !stores.r2)
        return reply({ error: "This read-only canary requires Supabase primary and configured R2" }, 409);
      if (!render || render.state !== "ready" || render.page_count < 1)
        return reply({ error: "Note must have a finished render" }, 409);
      const path = `${id}/${render.id}/1.webp`;
      const { data: firstPage, error: pageError } = await db.from("note_pages")
        .select("width,height").eq("render_id", render.id).eq("page_number", 1).maybeSingle();
      if (pageError || !firstPage)
        return reply({ error: "Page metadata missing" }, 409);
      const [pdfInfo, pageInfo] = await Promise.all([
        stores.r2.info("notes", `${id}/document.pdf`),
        stores.r2.info("note-pages", path),
      ]);
      if (!pdfInfo || !pageInfo ||
          pdfInfo.contentType !== "application/pdf" ||
          pageInfo.contentType !== "image/webp")
        return reply({ error: "R2 media object unavailable" }, 409);
      return reply({
        ok: true, provider: "supabase",
        pdfUrl: await stores.r2.signedRead("notes", `${id}/document.pdf`, TTL),
        pageUrl: await stores.r2.signedRead("note-pages", path, TTL),
        width: firstPage.width, height: firstPage.height, expiresIn: TTL,
      });
    }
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
      return reply({ url: await store.signedRead("note-pages", path, TTL), expiresIn: TTL });
    }
    // Every mutation verifies the real user and current database role inside this function.
    if (
      !actor ||
      !["admin", "university_admin", "contributor"].includes(actor.role) ||
      (!["admin", "university_admin"].includes(actor.role) && actor.id !== note.contributor_id)
    )
      return reply({ error: "Staff access required" }, 403);
    if (op === "verify-r2") {
      if (actor.role !== "admin") return reply({ error: "Admin access required" }, 403);
      if (!stores.r2 || store.provider !== "supabase")
        return reply({ error: "Keep Supabase primary until final audit completes" }, 409);
      if (!render || render.state !== "ready")
        return reply({ error: "Incomplete note render" }, 409);
      const { data: pages, error: pageError } = await db
        .from("note_pages").select("object_path").eq("note_id", id);
      const { data: original, error: originalError } = await db
        .from("note_files").select("object_path").eq("note_id", id).maybeSingle();
      if (pageError || originalError || !pages ||
          pages.length !== render.page_count ||
          original?.object_path !== `${id}/document.pdf`)
        return reply({ error: "Source inventory mismatch" }, 409);
      const paths = [
        { bucket: "notes" as const, path: `${id}/document.pdf`, max: 20971520 },
        ...pages.map(page => ({ bucket: "note-pages" as const, path: page.object_path, max: MAX_PAGE_BYTES })),
      ];
      let verified = 0;
      for (const item of paths) {
        const [sourceInfo, r2Info] = await Promise.all([
          stores.source.info(item.bucket, item.path),
          stores.r2.info(item.bucket, item.path),
        ]);
        if (!sourceInfo || !r2Info || sourceInfo.size !== r2Info.size ||
            sourceInfo.contentType !== r2Info.contentType)
          return reply({ error: "R2 inventory or metadata mismatch", verified, expected: paths.length }, 409);
        const [sourceBytes, r2Bytes] = await Promise.all([
          stores.source.read(item.bucket, item.path, item.max),
          stores.r2.read(item.bucket, item.path, item.max),
        ]);
        const [a,b] = await Promise.all([sourceBytes, r2Bytes].map(
          bytes => crypto.subtle.digest("SHA-256", bytes as BufferSource),
        ));
        if (!new Uint8Array(a).every((byte,i) => byte === new Uint8Array(b)[i]))
          return reply({ error: "R2 content checksum mismatch", verified, expected: paths.length }, 409);
        verified++;
      }
      const { data: current, error: freshError } = await db.from("notes")
        .select("updated_at,active_render_id").eq("id", id).single();
      if (freshError || current.updated_at !== note.updated_at ||
          current.active_render_id !== note.active_render_id)
        return reply({ error: "Note changed during final audit" }, 409);
      return reply({ ok: true, verifiedObjects: verified,
        expectedObjects: paths.length, provider: "supabase" });
    }
    if (op === "copy-to-r2") {
      if (actor.role !== "admin") return reply({ error: "Admin access required" }, 403);
      if (!stores.r2 || store.provider !== "supabase") return reply({ error: "Configure R2 first; copy while Supabase remains primary" }, 409);
      if (render && render.state !== "ready") return reply({ error: "Finish or reset active conversion before copying" }, 409);
      const { data: pages, error } = await db.from("note_pages").select("object_path").eq("note_id", id);
      if (error || !pages) return reply({ error: "Unable to enumerate note pages" }, 503);
      if (render && pages.length !== render.page_count)
        return reply({ error: "Source page inventory does not match render metadata" }, 409);
      const { data: originalRecord, error: originalError } = await db
        .from("note_files").select("object_path").eq("note_id", id).maybeSingle();
      if (originalError || originalRecord?.object_path !== `${id}/document.pdf`)
        return reply({ error: "Original PDF inventory missing or invalid" }, 409);
      let copied = 0;
      const objects = [
        { bucket: "notes" as const, path: `${id}/document.pdf`, max: 20971520 },
        ...(pages ?? []).map(p => ({ bucket: "note-pages" as const, path: p.object_path, max: MAX_PAGE_BYTES })),
      ];
      for (const object of objects) {
        const info = await stores.source.info(object.bucket, object.path);
        if (!info)
          return reply({ error: "A source object is missing; copy stopped" }, 409);
        const sourceBytes = await stores.source.read(object.bucket, object.path, object.max);
        await stores.r2.putIfAbsent(object.bucket, object.path, sourceBytes);
        const targetBytes = await stores.r2.read(object.bucket, object.path, object.max);
        const hashes = await Promise.all([sourceBytes, targetBytes].map(b => crypto.subtle.digest("SHA-256", b as BufferSource)));
        if (new Uint8Array(hashes[0]).some((b, i) => b !== new Uint8Array(hashes[1])[i])) return reply({ error: "R2 checksum mismatch; no source objects were deleted" }, 409);
        copied++;
      }
      const fresh = await db.from("notes").select("updated_at,active_render_id").eq("id", id).single();
      if (fresh.error || fresh.data.updated_at !== note.updated_at || fresh.data.active_render_id !== note.active_render_id) return reply({ error: "Note changed during copying; recheck before switching" }, 409);
      return reply({ ok: true, verifiedObjects: copied,
        expectedObjects: objects.length, sourcePreserved: true });
    }
    const originalPath = `${id}/document.pdf`;
    if (op === "original-info") return reply({ exists: Boolean(await store.info("notes", originalPath)), provider: store.provider });
    if (["original", "upload-original", "verify-original", "remove-original", "upload-page"].includes(op)) {
      if (note.status !== "draft") return reply({ error: "Draft required" }, 409);
      if (op === "original") return reply({ url: await store.signedRead("notes", originalPath, TTL) });
      if (op === "upload-page") {
        if (!render || render.id !== renderId || render.state !== "uploading" || !Number.isInteger(page) || page < 1 || page > render.page_count || !Number.isInteger(bytes) || bytes < 1 || bytes > MAX_PAGE_BYTES) return reply({ error: "Editable page and valid size required" }, 409);
        const path = `${id}/${render.id}/${page}.webp`;
        if (await store.info("note-pages", path)) return reply({ error: "Page already uploaded; reset before retrying" }, 409);
        return reply(await store.ticket("note-pages", path, bytes));
      }
      // Match original_is_mutable: a render must be reset before replacing a PDF.
      if (render) return reply({ error: "Reset conversion before changing the PDF" }, 409);
      if (op === "upload-original") {
        if (!Number.isInteger(bytes) || bytes < 20 || bytes > 20971520) return reply({ error: "Valid PDF size required" }, 400);
        const file = await db.from("note_files").select("object_path").eq("note_id", id).maybeSingle();
        if (file.error || file.data?.object_path !== originalPath || await store.info("notes", originalPath)) return reply({ error: "Upload unavailable; remove an existing PDF first" }, 409);
        return reply(await store.ticket("notes", originalPath, bytes));
      }
      if (op === "remove-original") {
        await store.remove("notes", [originalPath]);
        return reply({ ok: true });
      }
      const original = await store.read("notes", originalPath, 20971520);
      const header = new TextDecoder("ascii").decode(original.slice(0, 8));
      const trailer = new TextDecoder("ascii").decode(original.slice(-1024));
      if (original.length < 20 || !/^%PDF-(1\.[0-7]|2\.0)/.test(header) || !trailer.includes("%%EOF")) {
        await store.remove("notes", [originalPath]);
        return reply({ error: "Invalid PDF removed. Choose a valid PDF." }, 400);
      }
      return reply({ ok: true });
    }
    if (op === "unpublish") {
      if (!["admin", "university_admin"].includes(actor.role))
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
          await store.remove("note-pages", pages.map((p) => p.object_path));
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
      if (!["admin", "university_admin"].includes(actor.role))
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
        if (!await store.info("note-pages", p.object_path)) return reply({ error: "A page is missing" }, 409);
      }
      const { data: currentRole } = await db
        .from("staff_members")
        .select("role")
        .eq("user_id", actor.id)
        .maybeSingle();
      if (!["admin", "university_admin"].includes(currentRole?.role))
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
    const original = await store.read("notes", `${id}/document.pdf`, 20971520);
    const sha = Array.from(
      new Uint8Array(
        await crypto.subtle.digest("SHA-256", original as BufferSource),
      ),
      (b) => b.toString(16).padStart(2, "0"),
    ).join("");
    if (sha !== render.original_sha256)
      return reply({ error: "Original changed; reset and convert again" }, 409);
    let total = 0;
    const verified = [];
    for (const p of pages) {
      const info = await store.info("note-pages", p.object_path);
      if (
        !info || !info.size ||
        info.size > MAX_PAGE_BYTES ||
        info.contentType !== "image/webp"
      )
        return reply({ error: "Missing or invalid page image" }, 409);
      total += info.size;
      if (total > MAX_TOTAL_BYTES)
        return reply({ error: "Converted pages exceed the 24 MiB limit" }, 409);
      const dimensions = webpDimensions(
        await store.read("note-pages", p.object_path, MAX_PAGE_BYTES, "bytes=0-63"),
      );
      if (!dimensions) return reply({ error: "Invalid WebP dimensions" }, 409);
      verified.push({
        render_id: render.id,
        note_id: id,
        page_number: p.page_number,
        object_path: p.object_path,
        ...dimensions,
        size_bytes: info.size,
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

