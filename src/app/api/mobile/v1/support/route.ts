import { mobileJson, smallImage, verifiedMobileReader } from "@/lib/mobile-auth/native-forms";
import { resolveSupportMethodId } from "@/lib/support/resolve-method";

const validAmount = /^(?:0|[1-9][0-9]*)(?:\.[0-9]{1,2})?$/;

/** Only a bank-confirmable claim, NEVER an automatic payment approval. */
export async function GET(request: Request) {
  try {
    const reader = await verifiedMobileReader(request);
    if (!reader) return mobileJson({ error: "Verified sign-in required." }, 401);
    const [{ data: status }, { data: methods, error }, { data: phone }] =
      await Promise.all([
        reader.db.rpc("student_verification_status"),
        reader.db.rpc("support_enabled_methods"),
        reader.db.rpc("support_my_contact_phone"),
      ]);
    if (error || !Array.isArray(methods))
      return mobileJson({ error: "Support methods unavailable." }, 503);
    return mobileJson({
      eligible: status?.status === "verified",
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
    const reader = await verifiedMobileReader(request);
    if (!reader) return mobileJson({ error: "Verified sign-in required." }, 401);
    const { data: status, error: statusError } =
      await reader.db.rpc("student_verification_status");
    if (statusError || status?.status !== "verified")
      return mobileJson({ error: "Student Card must be verified before submitting support." }, 403);
    const image = await smallImage(request, "proof");
    if (!image) return mobileJson({ error: "Use a JPG, PNG or WebP receipt between 2 KB and 2.5 MB." }, 400);
    const { form } = image;
    if (form.get("consent") !== "yes")
      return mobileJson({ error: "Voluntary contribution consent is required." }, 400);
    const amountText = String(form.get("amount") ?? "");
    const amount = Number(amountText);
    const phoneInput = String(form.get("phone") ?? "").replace(/[\s()-]/g,"");
    const phone = /^\+923[0-9]{9}$/.test(phoneInput)
      ? "0" + phoneInput.slice(3) : phoneInput;
    const note = String(form.get("note") ?? "").trim();
    const name = String(form.get("name") ?? "").trim();
    if (!validAmount.test(amountText) || !Number.isFinite(amount) ||
        amount < 1 || amount > 1000000 || !/^03[0-9]{9}$/.test(phone) ||
        note.length > 350 || name.length > 100)
      return mobileJson({ error: "Invalid amount, phone, name or message." }, 400);
    const { data: methods, error: methodsError } =
      await reader.db.rpc("support_enabled_methods");
    if (methodsError || !Array.isArray(methods))
      return mobileJson({ error: "Support methods unavailable." }, 503);
    const method = resolveSupportMethodId(methods, form.get("method_id"));
    if (!method) return mobileJson({ error: "Select an enabled transfer method." }, 400);
    const path = `${crypto.randomUUID()}.${image.kind.ext}`;
    const { error: reserved } = await reader.db.rpc("reserve_support_proof_claim_v2", {
      p_method_id: method, p_amount: amount, p_name: name,
      p_phone: phone, p_note: note, p_path: path,
      p_public_name: form.get("public_name") === "yes",
      p_public_amount: form.get("public_name") === "yes" && form.get("public_amount") === "yes",
    });
    if (reserved) return mobileJson({ error: "Unable to reserve a receipt slot. Please retry." }, 403);
    const { error: uploaded } = await reader.db.storage
      .from("support-receipts").upload(path, image.bytes, {
        contentType: image.kind.mime, cacheControl: "0", upsert: false,
      });
    if (uploaded) {
      await reader.db.rpc("cancel_support_proof_v2", { p_path: path });
      return mobileJson({ error: "Receipt upload failed." }, 503);
    }
    const { error: finalized } = await reader.db.rpc("finalize_support_proof_v2", {
      p_path: path,
    });
    if (finalized)
      return mobileJson({ error: "Receipt uploaded but review could not be finalized. Contact the team before retrying.", needs_support: true }, 503);
    return mobileJson({ ok: true, status: "pending_review" });
  } catch {
    return mobileJson({ error: "Support claim unavailable." }, 503);
  }
}
