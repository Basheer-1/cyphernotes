import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { UUID } from "@/lib/notes/validation";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
};

function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status, headers });
}

/** Public directory: same published-note leaderboards as the website.
 * No auth, student IDs, contact emails, account state or application history.
 */
export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const accepted = new Set(["q", "department", "sort", "page", "departmentsPage"]);
  for (const key of p.keys()) {
    if (!accepted.has(key) || p.getAll(key).length > 1)
      return fail("Invalid contributor filters.");
  }
  const q = (p.get("q") ?? "").trim(),
    department = p.get("department") ?? "",
    sort = p.get("sort") === "name" ? "name" : "notes",
    rawPage = p.get("page") ?? "1",
    rawDepartmentsPage = p.get("departmentsPage") ?? "1";
  if (q.length > 100 || /[\x00-\x1f\x7f]/.test(q) ||
      (department !== "" && !UUID.test(department)) ||
      !/^[1-9]\d{0,3}$/.test(rawPage) ||
      !/^[1-9]\d{0,3}$/.test(rawDepartmentsPage) ||
      (p.has("sort") && !["name", "notes"].includes(p.get("sort")!)))
    return fail("Invalid contributor filters.");

  try {
    const db = await createClient();
    const page = Number(rawPage), departmentsPage = Number(rawDepartmentsPage);
    const [directory, boards, departments] = await Promise.all([
      db.rpc("contributor_directory", {
        p_query: q, p_department: department || null,
        p_sort: sort, p_page: page,
      }),
      db.rpc("contributor_leaderboards", { p_page: departmentsPage }),
      db.rpc("contributor_active_departments"),
    ]);
    if (directory.error || boards.error || departments.error ||
        !Array.isArray(directory.data) || !Array.isArray(boards.data) ||
        !Array.isArray(departments.data))
      return fail("Contributors temporarily unavailable.", 503);

    const safePerson = (person: Record<string, unknown>) => ({
      id: typeof person.id === "string" && UUID.test(person.id) ? person.id : null,
      name: typeof person.name === "string" ? person.name.slice(0, 120) : "",
      notes: typeof person.notes === "number" && Number.isFinite(person.notes)
        ? Math.max(0, Math.floor(person.notes)) : 0,
      departments: Array.isArray(person.departments)
        ? person.departments.filter((x): x is string =>
            typeof x === "string").slice(0, 5).map(x => x.slice(0, 120)) : [],
      rank: typeof person.rank === "number" ? person.rank : null,
      // Profile images are intentionally not publicized through this API
      // until their own permission-scoped mobile media endpoint exists.
    });
    const people = (directory.data as Array<Record<string, unknown>>)
      .map(safePerson).filter(x => x.id && x.name && x.notes > 0).slice(0, 24);
    const rankings = (boards.data as Array<Record<string, unknown>>)
      .map(group => ({
        id: typeof group.id === "string" && UUID.test(group.id) ? group.id : null,
        name: typeof group.name === "string" ? group.name.slice(0, 120) : "",
        leaders: Array.isArray(group.leaders)
          ? (group.leaders as Array<Record<string, unknown>>)
            .map(safePerson).filter(x => x.id && x.name && x.notes > 0).slice(0, 10)
          : [],
      }))
      .filter(group => group.id && group.name && group.leaders.length > 0)
      .slice(0, 6);
    return NextResponse.json({
      page, departmentsPage, sort,
      has_more: people.length === 24,
      items: people,
      leaderboards: rankings,
      departments: (departments.data as Array<Record<string, unknown>>)
        .filter(x => typeof x.id === "string" && UUID.test(x.id) &&
          typeof x.name === "string")
        .map(x => ({ id: x.id, name: (x.name as string).slice(0, 120) })),
    }, { headers });
  } catch {
    return fail("Contributors temporarily unavailable.", 503);
  }
}
