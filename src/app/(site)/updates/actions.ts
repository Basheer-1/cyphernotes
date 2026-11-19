"use server";
import { revalidatePath } from "next/cache";
import { field, UUID } from "@/lib/notes/validation";
import { requireUpdatesActor, requireUpdatesAdmin } from "@/lib/updates/auth";
import { UPDATE_CATEGORIES, trustedSourceUrl } from "@/lib/updates/types";
import type { ActionState } from "@/components/staff/action-form";
const VALID_SOURCE = ["university_website","campus_notice","community_report"];
function validate(form: FormData) {
  const title = field(form,"title"), summary = field(form,"summary"),
    body = field(form,"body"), category = field(form,"category"),
    stream = field(form,"stream"),
    sourceType = field(form,"source_type"), sourceLabel = field(form,"source_label"),
    rawUrl = field(form,"source_url"), rawApplicationUrl = field(form,"application_url"),
    eventDate = field(form,"event_date"), deadlineDate = field(form,"deadline_date");
  const sourceUrl = rawUrl ? trustedSourceUrl(rawUrl) : null;
  const applicationUrl = rawApplicationUrl ? trustedSourceUrl(rawApplicationUrl) : null;
  if (title.length < 8 || title.length > 180 || summary.length < 15 ||
    summary.length > 500 || body.length < 30 || body.length > 12000 ||
    sourceLabel.length < 3 || sourceLabel.length > 160 ||
    !UPDATE_CATEGORIES.includes(category as (typeof UPDATE_CATEGORIES)[number]) ||
    !VALID_SOURCE.includes(sourceType) || !["campus","opportunities"].includes(stream) ||
    (rawUrl && (!sourceUrl || rawUrl.length > 1500)) ||
    (rawApplicationUrl && (!applicationUrl || rawApplicationUrl.length > 1500)) ||
    (eventDate && !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) ||
    (deadlineDate && !/^\d{4}-\d{2}-\d{2}$/.test(deadlineDate)))
    return { error: "Check title (8–180), summary (15–500), text (30–12,000), category, source, optional links (HTTPS only), and dates." } as const;
  if (sourceType === "university_website" && sourceUrl) {
    try {
      if (!sourceUrl || !/(^|\.)smiu\.edu\.pk$/i.test(new URL(sourceUrl).hostname))
        return { error: "University website source links must use https://smiu.edu.pk." } as const;
    } catch { return { error: "Enter a valid SMIU website source link." } as const; }
  }
  return { data: {
    title, summary, body, category, stream, source_type: sourceType,
    source_label: sourceLabel, source_url: sourceUrl, application_url: applicationUrl,
    department_id: null, event_date: eventDate || null,
    deadline_date: deadlineDate || null,
  } } as const;
}
function refresh() {
  revalidatePath("/updates");
  revalidatePath("/updates/manage");
  revalidatePath("/", "layout");
}
export async function saveUniversityUpdate(_prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireUpdatesActor();
  const checked = validate(form);
  if ("error" in checked) return { error: checked.error };
  const id = field(form,"id");
  if (id && !UUID.test(id)) return { error: "Invalid update identifier." };
  if (id) {
    let q = actor.db.from("university_updates").update(checked.data).eq("id",id);
    if (!actor.admin) q = q.eq("author_id",actor.user.id).eq("status","draft");
    const { data, error } = await q.select("id").maybeSingle();
    if (error || !data) return { error: "Could not edit this update. Check permissions or the source link." };
  } else {
    const base = titleSlug(checked.data.title);
    const slug = base + "-" + crypto.randomUUID().slice(0,8);
    const { error } = await actor.db.from("university_updates")
      .insert({ ...checked.data, slug, author_id: actor.user.id, status: "draft" });
    if (error) return { error: "Could not create draft. Check content and permissions." };
  }
  refresh();
  return { success: id ? "Update saved." : "Draft created. Admin approval required before publication." };
}
function titleSlug(title: string) {
  const name = title.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
    .replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,100).replace(/-$/,"");
  return name || "university-update";
}
export async function moderateUniversityUpdate(_prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireUpdatesAdmin();
  const id = field(form,"id"), operation = field(form,"operation");
  if (!UUID.test(id) || !["keep","publish","archive","draft"].includes(operation))
    return { error: "Invalid update action." };
  const { data: existing, error: lookupError } = await actor.db.from("university_updates")
    .select("slug,status").eq("id",id).maybeSingle();
  if (lookupError || !existing) return { error: "Update not found. Reload and retry." };
  const targetStatus = operation === "keep" ? existing.status
    : operation === "publish" ? "published" : operation === "archive" ? "archived" : "draft";
  const changes = {
    status: targetStatus,
    is_pinned: targetStatus === "published" && field(form,"pinned") === "on",
    ...(targetStatus === "published" && existing.status !== "published"
      ? { published_at: new Date().toISOString(), published_by: actor.user.id }
      : {}),
  };
  const { data, error } = await actor.db.from("university_updates")
    .update(changes).eq("id",id).eq("status",existing.status).select("slug").maybeSingle();
  if (error || !data) return { error: "Could not apply the decision. The post may have changed; reload and retry." };
  refresh();
  revalidatePath("/updates/" + data.slug);
  return { success: targetStatus === "published" ? "Publication status and importance saved."
    : targetStatus === "archived" ? "Update archived from public view." : "Update saved as draft." };
}
export async function assignUpdatesEditor(_prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireUpdatesAdmin();
  const studentId = field(form,"student_id");
  const enable = field(form,"action") === "grant";
  if (studentId.length < 5 || studentId.length > 30 || !/^[a-z0-9-]+$/i.test(studentId) ||
      !["grant","revoke"].includes(field(form,"action"))) return { error: "Enter a valid Student ID and action." };
  const { error } = await actor.db.rpc("admin_set_updates_editor", {
    p_student_id: studentId, p_enable: enable,
  });
  if (error) return { error: "Unable to update role. Student must have an approved Student Card, an active verified account, and a linked Student ID." };
  refresh();
  return { success: enable ? "Updates Editor role granted. Existing contributor role preserved." : "Updates Editor role revoked. Other roles preserved." };
}
