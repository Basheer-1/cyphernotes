import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { mobileJson, smallImage, verifiedMobileReader } from "@/lib/mobile-auth/native-forms";
import { resolveSupportMethodId } from "@/lib/support/resolve-method";

function anonymousDb() {
  const config = getSupabaseConfig();
  if (!config) return null;
  return createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function supportSession(request: Request) {
  const provided = request.headers.has("authorization");
  const reader = await verifiedMobileReader(request);
  if (provided && !reader) return null;
  const db = reader?.db ?? anonymousDb();
  return db ? { db, reader } : null;
}


const validAmount = /^(?:0|[1-9][0-9]*)(?:\.[0-9]{1,2})?$/;

/** Only a bank-confirmable claim, NEVER an automatic payment approval. */
export async function GET(request: Request) {
  try {
    const session = await supportSession(request);
    if (!session) return mobileJson({ error: "Sign-in validation failed." }, 401);
    const { db, reader } = session;
    const [{ data: status }, { data: methods, error }, { data: phone }] =
      await Promise.all([
        reader ? db.rpc("student_verification_status") : Promise.resolve({ data: null }),
        db.rpc("support_enabled_methods"),
        reader ? db.rpc("support_my_contact_phone") : Promise.resolve({ data: null }),
      ]);
    if (error || !Array.isArray(methods))
      return mobileJson({ error: "Support methods unavailable." }, 503);
    return mobileJson({
      eligible: !reader || status?.status === "verified",
      guest: !reader,
      methods: methods.map((m: Record<string, unknown>) => ({
        id: m.id, label: m.label, recipient_name: m.recipient_name,
        payment_identifier: m.payment_identifier, instructions: m.instructions,
      })),
      phone: typeof phone === "string" ? phone : null,
    });
  } catch {
    return mobileJson({ error: "Support unavailable." }, 503);
  }
}

export async function POST(request: Request) {
  try {
    const session = await supportSession(request);
    if (!session) return mobileJson({ error: "Sign-in validation failed." }, 401);
    const { db, reader } = session;
    if (reader) {
      const { data: status, error: statusError } =
        await db.rpc("student_verification_status");
      if (statusError || status?.status !== "verified")
        return mobileJson({ error: "Student Card must be verified before submitting support." }, 403);
    }
    const image = await smallImage(request, "proof");
    if (!image) return mobileJson({ error: "Use a JPG, PNG or WebP receipt between 2 KB and 2.5 MB." }, 400);
    const { form } = image;
    if (form.get("consent") !== "yes")
      return mobileJson({ error: "Voluntary contribution consent is required." }, 400);
    // Mirror the website's basic anti-automation timing / honeypot guard.
    if (form.get("website")) return mobileJson({ error: "Invalid submission." }, 400);
    const startedAt = Number(form.get("started_at"));
    if (!Number.isSafeInteger(startedAt) || Date.now() - startedAt < 3000 ||
        Date.now() - startedAt > 86400000)
      return mobileJson({ error: "Form expired or submitted too quickly." }, 400);
    const amountText = String(form.get("amount") ?? "");
    const amount = Number(amountText);
    const phoneInput = String(form.get("phone") ?? "").replace(/[\s()-]/g,"");
    const phone = /^\+923[0-9]{9}$/.test(phoneInput)
      ? "0" + phoneInput.slice(3) : phoneInput;
    const note = String(form.get("note") ?? "").trim();
    const name = String(form.get("name") ?? "").trim();
    if ((!reader && (name.length < 2 || name.length > 100)) ||
        !validAmount.test(amountText) || !Number.isFinite(amount) ||
        amount < 1 || amount > 1000000 || !/^03[0-9]{9}$/.test(phone) ||
        note.length > 350 || name.length > 100)
      return mobileJson({ error: "Invalid amount, phone, name or message." }, 400);
    const { data: methods, error: methodsError } =
      await db.rpc("support_enabled_methods");
    if (methodsError || !Array.isArray(methods))
      return mobileJson({ error: "Support methods unavailable." }, 503);
    const method = resolveSupportMethodId(methods, form.get("method_id"));
    if (!method) return mobileJson({ error: "Select an enabled transfer method." }, 400);
    const path = `${crypto.randomUUID()}.${image.kind.ext}`;
    const { error: reserved } = await db.rpc("reserve_support_proof_claim_v2", {
      p_method_id: method, p_amount: amount, p_name: name,
      p_phone: phone, p_note: note, p_path: path,
      p_public_name: form.get("public_name") === "yes",
      p_public_amount: form.get("public_name") === "yes" && form.get("public_amount") === "yes",
    });
    if (reserved) return mobileJson({ error: "Unable to reserve a receipt slot. Please retry." }, 403);
    const { error: uploaded } = await db.storage
      .from("support-receipts").upload(path, image.bytes, {
        contentType: image.kind.mime, cacheControl: "0", upsert: false,
      });
    if (uploaded) {
      await db.rpc("cancel_support_proof_v2", { p_path: path });
      return mobileJson({ error: "Receipt upload failed." }, 503);
    }
    const { error: finalized } = await db.rpc("finalize_support_proof_v2", {
      p_path: path,
    });
    if (finalized)
      return mobileJson({ error: "Receipt uploaded but review could not be finalized. Contact the team before retrying.", needs_support: true }, 503);
    return mobileJson({ ok: true, status: "pending_review" });
  } catch {
    return mobileJson({ error: "Support claim unavailable." }, 503);
  }
}
