import { Suspense } from "react";
import Link from "next/link";
import { requireStaff } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { getCatalogue } from "@/lib/catalogue/data";
import { logout } from "@/app/(site)/login/actions";

export const metadata = { title: "Staff workspace" };

type Filters = {
  page?: string;
  status?: string;
  department?: string;
  semester?: string;
  subject?: string;
  q?: string;
  sort?: string;
};

const PER_PAGE = 20;
const selectClass =
  "mt-2 min-h-11 w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

async function Workspace({ searchParams }: { searchParams: Promise<Filters> }) {
  const staff = await requireStaff();
  const params = await searchParams;
  const db = await createClient();
  const catalogue = await getCatalogue();

  const rawPage = Number(params.page ?? "1");
  const page = Number.isSafeInteger(rawPage) && rawPage >= 1 && rawPage <= 10000 ? rawPage : 1;
  const status = params.status === "draft" || params.status === "published" ? params.status : "";
  const department = catalogue.departments.some(d => d.id === params.department) ? params.department! : "";
  const semester = /^[1-8]$/.test(params.semester ?? "") ? params.semester! : "";
  const subject = catalogue.subjects.some(s => s.id === params.subject) ? params.subject! : "";
  const search = (params.q ?? "").trim().slice(0, 100);
  const sort = ["newest", "oldest", "title"].includes(params.sort ?? "") ? params.sort! : "newest";

  // Only departments/semesters/subjects with accessible notes appear in the filters.
  // Respect existing Supabase RLS plus explicit contributor ownership.
  let inventoryQuery = db.from("notes").select("subject_id,status").limit(1000);
  if (staff.role !== "admin" && staff.role !== "university_admin")
    inventoryQuery = inventoryQuery.eq("contributor_id", staff.user.id);
  const { data: inventory, error: inventoryError } = await inventoryQuery;
  if (inventoryError) throw new Error("Unable to load staff note filters.");
  const noteSubjectIds = new Set((inventory ?? []).map(n => n.subject_id));
  const availableSubjects = catalogue.subjects.filter(s => noteSubjectIds.has(s.id));
  const availableDepartmentIds = new Set(availableSubjects.map(s => s.department_id));
  const departments = catalogue.departments.filter(d => availableDepartmentIds.has(d.id));
  const subjectPool = availableSubjects.filter(s =>
    (!department || s.department_id === department) &&
    (!semester || String(s.semester) === semester),
  );
  const semesterOptions = [...new Set(availableSubjects
    .filter(s => !department || s.department_id === department)
    .map(s => s.semester))].sort((a, b) => a - b);

  // All filters are applied to the database before pagination, not just
  // to the 20 displayed items.
  let query = db.from("notes")
    .select("id,title,status,subject_id,updated_at,contributor_name", { count: "exact" });
  if (staff.role !== "admin" && staff.role !== "university_admin") query = query.eq("contributor_id", staff.user.id);
  if (status) query = query.eq("status", status);
  if (search) query = query.ilike("title", `%${search.replace(/[\\%_]/g, "\\$&")}%`);
  const matchingSubjects = catalogue.subjects.filter(s =>
    (!department || s.department_id === department) &&
    (!semester || String(s.semester) === semester) &&
    (!subject || s.id === subject),
  );
  // Restrict by Subject even without department/semester.
  const filterByCatalogue = Boolean(department || semester || subject);
  let notes: Array<{ id: string; title: string; status: string; subject_id: string; updated_at: string; contributor_name: string | null }> = [];
  let total = 0;
  if (!filterByCatalogue || matchingSubjects.length) {
    if (filterByCatalogue)
      query = query.in("subject_id", matchingSubjects.map(s => s.id));
    query = sort === "title"
      ? query.order("title", { ascending: true }).order("id")
      : query.order("updated_at", { ascending: sort === "oldest" }).order("id");
    const { data, error, count } = await query.range((page - 1) * PER_PAGE, page * PER_PAGE - 1);
    if (error) throw new Error("Unable to load notes. Please retry.");
    notes = data ?? [];
    total = count ?? 0;
  }

  const hasFilters = Boolean(status || department || semester || subject || search || sort !== "newest");
  function hrefFor(update: Partial<Filters>) {
    const next = new URLSearchParams();
    const state = { status, department, semester, subject, q: search, sort, ...update };
    for (const [key, value] of Object.entries(state))
      if (value && !(key === "sort" && value === "newest")) next.set(key, value);
    return `/staff${next.size ? "?" + next.toString() : ""}`;
  }
  const statusCounts = {
    all: inventory?.length ?? 0,
    draft: inventory?.filter(n => n.status === "draft").length ?? 0,
    published: inventory?.filter(n => n.status === "published").length ?? 0,
  };
  const subjectById = new Map(catalogue.subjects.map(s => [s.id, s]));
  const departmentById = new Map(catalogue.departments.map(d => [d.id, d]));
  const pageCount = Math.max(1, Math.ceil(total / PER_PAGE));
  return (
    <div className="space-y-6">
      <section className="glass-panel p-6 sm:p-10">
        <p className="text-sm font-medium text-accent capitalize">{staff.role}</p>
        <h1 className="mt-3 font-heading text-3xl font-bold">Staff workspace</h1>
        <p className="mt-4 break-words text-muted">
          Manage your notes, PDFs and drafts. Signed in as {staff.user.email}
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-5">
          <Link href="/staff/notes/new"
            className="inline-flex min-h-11 items-center rounded-xl bg-accent-fill px-5 py-3 font-medium text-white">
            New draft
          </Link>
          {(staff.role === "admin" || staff.role === "university_admin") && <Link href="/admin" className="text-accent">Admin dashboard</Link>}
          <form action={logout}>
            <button className="min-h-11 rounded-xl border border-line bg-surface-solid px-5 py-3">Sign out</button>
          </form>
        </div>
      </section>

      <section className="glass-panel p-6 sm:p-10" aria-labelledby="notes-heading">
        <h2 id="notes-heading" className="font-heading text-xl font-semibold">
          {(staff.role === "admin" || staff.role === "university_admin") ? "All notes" : "Your notes"}
        </h2>
        <p className="mt-2 text-sm text-muted">
          Drafts remain private. Only administrators can publish reviewed page images.
        </p>

        <nav aria-label="Filter by publication status" className="mt-6 flex flex-wrap gap-2">
          {([
            ["", "All notes", statusCounts.all],
            ["draft", "Drafts", statusCounts.draft],
            ["published", "Published", statusCounts.published],
          ] as const).map(([value, label, count]) =>
            <Link key={label} href={hrefFor({ status: value, page: "" })}
              aria-current={status === value ? "page" : undefined}
              className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium transition-colors ${status === value
                ? "border-accent bg-accent-fill text-white"
                : "border-line bg-surface-solid text-foreground hover:text-accent"}`}>
              {label} <span className="opacity-75">({count})</span>
            </Link>,
          )}
        </nav>

        <form method="get" action="/staff" role="search" className="mt-5 space-y-4 rounded-xl border border-line bg-surface p-4 sm:p-5">
          {status && <input type="hidden" name="status" value={status} />}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-sm font-medium">
              Search notes
              <input name="q" type="search" maxLength={100} defaultValue={search}
                placeholder="Search by note title…" className={selectClass} />
            </label>
            <label className="text-sm font-medium">
              Department
              <select name="department" defaultValue={department} className={selectClass}>
                <option value="">All departments</option>
                {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium">
              Semester
              <select name="semester" defaultValue={semester} className={selectClass}>
                <option value="">All semesters</option>
                {semesterOptions.map(n => <option key={n} value={n}>Semester {n}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium">
              Subject
              <select name="subject" defaultValue={subject} className={selectClass}>
                <option value="">All subjects</option>
                {subjectPool.map(s =>
                  <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium">
              Sort by
              <select name="sort" defaultValue={sort} className={selectClass}>
                <option value="newest">Recently updated</option>
                <option value="oldest">Oldest updated</option>
                <option value="title">Title (A–Z)</option>
              </select>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button type="submit" className="min-h-11 rounded-xl bg-accent-fill px-5 py-2 font-medium text-white">
              Apply filters
            </button>
            {hasFilters && <Link href="/staff" className="inline-flex min-h-11 items-center text-sm text-accent">
              Clear all filters
            </Link>}
          </div>
        </form>

        <p role="status" className="mt-5 text-sm text-muted">
          Showing {notes.length ? (page - 1) * PER_PAGE + 1 : 0}–{Math.min(page * PER_PAGE, total)} of {total} matching notes
        </p>
        {notes.length ? (
          <ul className="mt-2 divide-y divide-line">
            {notes.map(note => {
              const s = subjectById.get(note.subject_id);
              const departmentName = s ? departmentById.get(s.department_id)?.name : undefined;
              return (
                <li key={note.id} className="py-5">
                  <div className="flex flex-wrap items-center gap-3">
                    <Link href={`/staff/notes/${note.id}`}
                      className="break-words font-medium text-foreground hover:text-accent">
                      {note.title}
                    </Link>
                    <span className={`rounded-full border px-2.5 py-1 text-xs font-medium ${note.status === "draft"
                      ? "border-amber-500/40 text-amber-500"
                      : "border-emerald-500/40 text-emerald-500"}`}>
                      {note.status === "draft" ? "Draft" : "Published"}
                    </span>
                  </div>
                  {note.status === "draft" && (
                    <p className="mt-2 text-sm font-medium text-foreground">
                      Submitted by: {note.contributor_name?.trim() || "Contributor name unavailable"}
                    </p>
                  )}
                  <p className="mt-2 text-sm text-muted">
                    {[departmentName, s?.code, s?.name, s ? `Semester ${s.semester}` : undefined]
                      .filter(Boolean).join(" · ") || "Subject not found"}
                  </p>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="mt-6 rounded-xl border border-line p-5">
            <p className="text-muted">
              {hasFilters ? "No notes match these filters. Try another department, semester or subject." :
                "No notes yet. Create your first draft to get started."}
            </p>
            {hasFilters && <Link href="/staff" className="mt-3 inline-block text-sm text-accent">Clear filters</Link>}
          </div>
        )}
        <nav aria-label="Note pages" className="mt-6 flex flex-wrap items-center gap-6 text-sm">
          {page > 1 && <Link href={hrefFor({ page: String(page - 1) })} className="text-accent">Previous</Link>}
          <span className="text-muted">Page {page} of {pageCount}</span>
          {page < pageCount && <Link href={hrefFor({ page: String(page + 1) })} className="text-accent">Next</Link>}
        </nav>
      </section>
    </div>
  );
}

export default function StaffPage(props: { searchParams: Promise<Filters> }) {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-16">
      <Suspense fallback={<p>Checking staff access…</p>}><Workspace {...props} /></Suspense>
    </main>
  );
}
