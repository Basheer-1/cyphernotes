import { createClient } from "@supabase/supabase-js";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json", "cache-control": "private, no-store" },
});
const internalEmail = (loginId: string) =>
  loginId.toLowerCase() + "@accounts.smiunotes.com";

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const adminKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const publicKey = Deno.env.get("SUPABASE_ANON_KEY");
  const bearer = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!url || !adminKey || !publicKey || !bearer) return json({ error: "Unauthorized" }, 401);
  const member = createClient(url, publicKey, {
    global: { headers: { Authorization: "Bearer " + bearer } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: identity, error: identityError } = await member.auth.getUser(bearer);
  if (identityError || !identity.user) return json({ error: "Unauthorized" }, 401);
  const { data: authorized, error: authorizationError } =
    await member.rpc("can_provision_council_admin");
  if (authorizationError || authorized !== true) return json({ error: "Forbidden" }, 403);

  let loginId = "";
  try {
    const body = await request.json();
    loginId = typeof body?.login_id === "string" ? body.login_id : "";
  } catch { return json({ error: "Invalid input" }, 400); }
  if (loginId !== "COUNCIL-ADMIN-01" && loginId !== "COUNCIL-ADMIN-02")
    return json({ error: "Invalid login ID" }, 400);
  const service = createClient(url, adminKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // Password is generated in the trusted server runtime, returned once to
  // the authorized admin, never stored or logged in plaintext.
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const password = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
  const email = internalEmail(loginId);
  const { data: created, error: createError } = await service.auth.admin.createUser({
    email, password, email_confirm: true,
    app_metadata: { institutional_account: true },
  });
  if (createError || !created.user) return json({ error: "Account already exists or could not be created." }, 409);
  const { data: linked, error: linkError } = await service.rpc("provision_council_admin", {
    p_login_id: loginId, p_user_id: created.user.id,
  });
  if (linkError || linked !== true) {
    // No staff permission was granted. Don't silently weaken permission checks.
    // Cleanup the newly-created orphan only if it could not be linked.
    await service.auth.admin.deleteUser(created.user.id);
    return json({ error: "Could not configure administrator access." }, 503);
  }
  return json({ login_id: loginId, password });
});
