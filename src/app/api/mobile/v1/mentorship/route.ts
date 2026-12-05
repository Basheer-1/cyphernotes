import { mobileJson, verifiedMobileReader } from "@/lib/mobile-auth/native-forms";
import { mentorshipDashboard, updateMentorship } from "@/lib/mentorship";

export async function GET(request: Request) {
  try {
    const reader = await verifiedMobileReader(request);
    if (!reader) return mobileJson({ error: "Student sign-in required." }, 401);
    const dashboard = await mentorshipDashboard(reader.db, "student");
    return dashboard ? mobileJson(dashboard) : mobileJson({ error: "Verified Student Card required." }, 403);
  } catch {
    return mobileJson({ error: "Unable to load mentorship." }, 503);
  }
}

export async function POST(request: Request) {
  try {
    const reader = await verifiedMobileReader(request);
    if (!reader) return mobileJson({ error: "Student sign-in required." }, 401);
    const payload = await request.json().catch(() => null);
    if (!payload || !["book", "cancel"].includes(payload.action) ||
        typeof payload.id !== "string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(payload.id))
      return mobileJson({ error: "Invalid session request." }, 400);
    const result = await updateMentorship(reader.db, { p_action: payload.action, p_id: payload.id });
    if (result.forbidden) return mobileJson({ error: "Verified student access required." }, 403);
    return result.ok ? mobileJson({ ok: true }) : mobileJson({ error: "This session is no longer available for that action." }, 409);
  } catch {
    return mobileJson({ error: "Unable to update mentorship." }, 503);
  }
}
