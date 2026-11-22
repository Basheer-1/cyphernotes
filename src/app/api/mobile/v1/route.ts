import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { parseFilters } from "@/lib/browse/filters";
import { getPublishedNotes, getNoteFilterFacets, getPublicCatalogue } from "@/lib/browse/data";
import { forumCategories, type Thread, type Reply } from "@/lib/forum/types";
import { publicMedia } from "@/lib/media/access";
import { UUID } from "@/lib/notes/validation";
import { trustedSourceUrl } from "@/lib/updates/types";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
};

/**
 * Public, read-only, versioned mobile catalogue API.
 * Never expose private storage paths, signed URLs, auth tokens or draft data.
 * This API uses the same reader-authorized queries as the public site.
 */
export async function GET(request: NextRequest) {
  const kind = request.nextUrl.searchParams.get("kind");
  if (kind !== "notes" && kind !== "updates" && kind !== "filters" && kind !== "community" && kind !== "thread" && kind !== "manifest") {
    return NextResponse.json({ error: "Invalid resource." }, { status: 400, headers });
  }
  try {
    if (kind === "manifest") {
      const values = request.nextUrl.searchParams.getAll("id");
      if (values.length !== 1 || !UUID.test(values[0])) {
        return NextResponse.json({ error: "Invalid note." }, { status: 400, headers });
      }
      // The existing note-media function authorizes public published pages.
      // Drafts and sensitive notes are rejected for unauthenticated readers.
      const result = await publicMedia({ op: "manifest", id: values[0] });
      if (!result) {
        return NextResponse.json({ error: "Reader not available." }, {
          status: 404, headers,
        });
      }
      return NextResponse.json({
        title: result.title,
        description: result.description,
        pageCount: result.pageCount,
        pages: result.pages,
      }, { headers });
    }
    if (kind === "filters") {
      const [catalogue, facets] = await Promise.all([
        getPublicCatalogue(), getNoteFilterFacets(),
      ]);
      const departmentIds = new Set(facets.map((f) => f.department_id));
      const subjectIds = new Set(facets.map((f) => f.subject_id));
      return NextResponse.json({
        departments: catalogue.departments
          .filter((d) => departmentIds.has(d.id))
          .map((d) => ({ id: d.id, name: d.name })),
        subjects: catalogue.subjects
          .filter((s) => subjectIds.has(s.id))
          .map((s) => ({
            id: s.id, name: s.name, code: s.code,
            department_id: s.department_id, semester: s.semester,
          })),
        semesters: [...new Set(facets.map((f) => f.semester))].sort((a,b) => a-b),
      }, { headers });
    }
    if (kind === "notes") {
      const params: Record<string, string> = {};
      for (const key of ["q", "department", "subject", "semester", "lecturer", "sort", "page"]) {
        const all = request.nextUrl.searchParams.getAll(key);
        if (all.length > 1) {
          return NextResponse.json({ error: "Duplicate filter." }, { status: 400, headers });
        }
        if (all.length) params[key] = all[0];
      }
      const parsed = parseFilters(params);
      if (parsed.error) {
        return NextResponse.json({ error: parsed.error }, { status: 400, headers });
      }
      const rows = await getPublishedNotes(parsed.filters, 12);
      return NextResponse.json({
        page: parsed.filters.page,
        total: Number(rows[0]?.total_count ?? 0),
        items: rows.map(({ id, title, description, updated_at, subject_name,
          subject_code, semester, department_name, department_id, subject_id,
          is_sensitive, lecturer_names, contributor_name }) => ({
            id, title, description, updated_at, subject_name, subject_code,
            semester, department_name, department_id, subject_id,
            is_sensitive, lecturer_names, contributor_name,
            url: "/notes/" + encodeURIComponent(id),
          })),
      }, { headers });
    }
    if (kind === "thread") {
      const p = request.nextUrl.searchParams;
      const ids = p.getAll("id");
      const pages = p.getAll("page");
      if (ids.length !== 1 || !UUID.test(ids[0]) || pages.length > 1 ||
          (pages.length === 1 && !/^[1-9]\d{0,2}$/.test(pages[0]))) {
        return NextResponse.json({ error: "Invalid discussion." }, { status: 400, headers });
      }
      const page = pages.length ? Number(pages[0]) : 1;
      const db = await createClient();
      const { data, error } = await db.rpc("forum_thread", {
        p_id: ids[0], p_page: page,
      });
      if (error) throw error;
      if (!data?.thread || data.thread.hidden) {
        return NextResponse.json({ error: "Discussion not found." }, { status: 404, headers });
      }
      const t = data.thread as Thread;
      const replies = (data.replies ?? []) as Reply[];
      return NextResponse.json({
        thread: {
          id: t.id, title: t.title, body: t.body ?? "",
          author_name: t.author_name, category: t.category,
          created_at: t.created_at, pinned: t.pinned,
          locked: t.locked, replies: t.replies ?? 0,
        },
        page, has_more: replies.length > 25,
        replies: replies.slice(0, 25).filter((r) => !r.hidden).map((r) => ({
          id: r.id, body: r.body, author_name: r.author_name,
          created_at: r.created_at,
        })),
      }, { headers });
    }
    if (kind === "community") {
      const p = request.nextUrl.searchParams;
      const pageText = p.get("page") ?? "1";
      if (!/^[1-9]\d{0,2}$/.test(pageText)) {
        return NextResponse.json({ error: "Invalid page." }, { status: 400, headers });
      }
      const page = Number(pageText);
      const q = (p.get("q") ?? "").trim();
      if (q.length > 100 || /[\x00-\x1f\x7f]/.test(q)) {
        return NextResponse.json({ error: "Invalid search." }, { status: 400, headers });
      }
      const category = p.get("category") ?? "";
      if (category && !forumCategories.some(([value]) => value === category)) {
        return NextResponse.json({ error: "Invalid category." }, { status: 400, headers });
      }
      const db = await createClient();
      const { data, error } = await db.rpc("forum_list", {
        p_query: q, p_category: category, p_page: page, p_archive: false,
      });
      if (error) throw error;
      const threads = (data ?? []) as Thread[];
      return NextResponse.json({
        page,
        has_more: threads.length > 24,
        items: threads.slice(0, 24).filter((t) => !t.hidden).map((t) => ({
          id: t.id, title: t.title, preview: t.preview ?? "",
          author_name: t.author_name, category: t.category,
          created_at: t.created_at, replies: t.replies ?? 0,
          pinned: t.pinned, locked: t.locked,
          url: "/forum/" + encodeURIComponent(t.id),
        })),
      }, { headers });
    }
    const p = request.nextUrl.searchParams;
    const rawPage = p.get("page") ?? "1";
    if (!/^[1-9]\d{0,2}$/.test(rawPage)) {
      return NextResponse.json({ error: "Invalid page." }, { status: 400, headers });
    }
    const page = Number(rawPage);
    const stream = p.get("stream") ?? "";
    if (p.getAll("stream").length > 1 || p.getAll("category").length > 1) {
      return NextResponse.json({ error: "Duplicate filter." }, { status: 400, headers });
    }
    if (stream && stream !== "campus" && stream !== "opportunities") {
      return NextResponse.json({ error: "Invalid stream." }, { status: 400, headers });
    }
    const category = p.get("category") ?? "";
    const allowedCategories = [
      "academics", "exams", "admissions", "fees", "events",
      "scholarships", "campus", "opportunities", "other",
    ];
    if (category && !allowedCategories.includes(category)) {
      return NextResponse.json({ error: "Invalid category." }, { status: 400, headers });
    }
    const q = (p.get("q") ?? "").trim();
    if (q.length > 100 || /[\x00-\x1f\x7f]/.test(q)) {
      return NextResponse.json({ error: "Invalid search." }, { status: 400, headers });
    }
    const db = await createClient();
    let query = db.from("university_updates").select(
      "id,slug,title,summary,body,category,stream,cover_path,event_date,deadline_date,is_pinned,published_at,application_url,source_url,source_label",
      { count: "exact" },
    )
      .eq("status", "published");
    if (stream) query = query.eq("stream", stream);
    if (category) query = query.eq("category", category);
    if (q) query = query.textSearch("search_vector", q, { type: "plain", config: "english" });
    const { data, error, count } = await query.order("is_pinned", { ascending: false })
      .order("published_at", { ascending: false })
      .order("id").range((page - 1) * 12, page * 12 - 1);
    if (error) throw error;
    return NextResponse.json({
      page, total: count ?? 0,
      items: (data ?? []).map((u) => ({
        id: u.id, slug: u.slug, title: u.title, summary: u.summary, body: u.body,
        stream: u.stream, category: u.category,
        event_date: u.event_date, deadline_date: u.deadline_date,
        published_at: u.published_at, is_pinned: u.is_pinned,
        application_url: trustedSourceUrl(u.application_url),
        source_url: trustedSourceUrl(u.source_url),
        source_label: u.source_label,
        url: "/updates/" + encodeURIComponent(u.slug),
        image_url: u.cover_path ? "/api/updates/image/" + encodeURIComponent(u.id) : null,
      })),
    }, { headers });
  } catch {
    return NextResponse.json({ error: "Content temporarily unavailable." }, {
      status: 503, headers,
    });
  }
}
