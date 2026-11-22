import { mobileJson, smallImage, verifiedMobileReader } from "@/lib/mobile-auth/native-forms";

/** Native student-card upload; mirrors the website's RLS and RPC workflow. */
export async function POST(request: Request) {
  try {
    const reader = await verifiedMobileReader(request);
    if (!reader) return mobileJson({ error: "Verified sign-in required." }, 401);
    const { data: verification, error: statusError } =
      await reader.db.rpc("student_verification_status");
    if (statusError || verification?.status !== "pending")
      return mobileJson({ error: "Student Card upload is not available for your current status." }, 403);
    const image = await smallImage(request, "card");
    if (!image) return mobileJson({ error: "Choose a JPG, PNG or WebP image, 2 KB–2.5 MB." }, 400);
    const path = `${reader.user.id}/${crypto.randomUUID()}.${image.kind.ext}`;
    const { error: uploadError } = await reader.db.storage
      .from("student-cards").upload(path, image.bytes, {
        contentType: image.kind.mime, cacheControl: "0", upsert: false,
      });
    if (uploadError)
      return mobileJson({ error: "Card upload failed. Please retry." }, 503);
    const { error: recordError } = await reader.db.rpc("submit_student_card", {
      p_path: path, p_mime: image.kind.mime,
    });
    if (recordError) {
      await reader.db.storage.from("student-cards").remove([path]);
      return mobileJson({ error: "Verification request could not be saved." }, 503);
    }
    return mobileJson({ ok: true, status: "submitted" });
  } catch {
    return mobileJson({ error: "Unable to submit Student Card." }, 503);
  }
}
