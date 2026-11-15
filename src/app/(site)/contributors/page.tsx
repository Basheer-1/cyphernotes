import { Suspense } from "react";
import Link from "next/link";
import { getReader } from "@/lib/students/access";
import { createClient } from "@/lib/supabase/server";
import { AuthPrompt } from "@/components/auth/auth-prompt";
import { Avatar } from "@/components/ui/avatar";
import { SearchSuggestions } from "@/components/ui/search-suggestions";
import { Reveal } from "@/components/ui/reveal";
import type { Contributor, DepartmentLeaders } from "@/lib/contributors/types";
import { UUID } from "@/lib/notes/validation";
import Loading from "./loading";
import { publicPageMetadata } from "@/lib/seo";
export const metadata = publicPageMetadata("/contributors", "Contributors", "Meet the students sharing published SMIU course notes and explore department contributor rankings.");
type Params = {
  q?: string;
  department?: string;
  sort?: string;
  page?: string;
  departmentsPage?: string;
};
function pageNumber(value?: string) {
  const n = Number(value ?? 1);
  return Number.isInteger(n) && n > 0 && n <= 10000 ? n : 1;
}
async function Content({ searchParams }: { searchParams: Promise<Params> }) {
  const reader = await getReader();
  const db = reader?.db ?? await createClient();
  const p = await searchParams;
  const page = pageNumber(p.page),
    departmentPage = pageNumber(p.departmentsPage),
    q = (p.q ?? "").slice(0, 100),
    department = UUID.test(p.department ?? "") ? p.department! : "",
    sort = p.sort === "name" ? "name" : "notes";
  const [directory, boards, departments] = await Promise.all([
    db.rpc("contributor_directory", {
      p_query: q,
      p_department: department || null,
      p_sort: sort,
      p_page: page,
    }),
    db.rpc("contributor_leaderboards", { p_page: departmentPage }),
    db.rpc("contributor_active_departments"),
  ]);
  if (directory.error || boards.error || departments.error)
    throw new Error("Unable to load contributors. Please retry.");
  const people = (directory.data as Contributor[]).filter((person) => person.notes > 0),
    rankings = (boards.data as DepartmentLeaders[]).filter((group) =>
      group.leaders.some((person) => person.notes > 0)),
    activeDepartments = departments.data as Array<{ id: string; name: string }>;
  const href = (patch: Partial<Record<keyof Params, string>>) => {
    const values = {
      q,
      department,
      sort,
      page: String(page),
      departmentsPage: String(departmentPage),
      ...patch,
    };
    return `/contributors?${new URLSearchParams(values)}`;
  };
  return (
    <div className="space-y-12">
      <Reveal>
        <section className="glass-panel p-7 sm:p-10">
          <p className="text-sm font-semibold uppercase tracking-widest text-accent">
            Made by students
          </p>
          <h1 className="mt-3 font-heading text-4xl font-bold tracking-tight">
            The people behind your notes.
          </h1>
          <p className="mt-4 max-w-2xl leading-relaxed text-muted">
            Every shared page makes learning a little easier. Meet our
            contributors and discover the most active voices in each department.
          </p>
          {reader ? <Link
            href="/profile/contribute"
            className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-accent-fill px-5 py-3 font-medium text-white"
          >
            Become a Contributor{" "}
            <span className="ml-3" aria-hidden="true">
              ↗
            </span>
          </Link> : <AuthPrompt label="Become a Contributor" />}
        </section>
      </Reveal>
      <section aria-labelledby="rankings-title">
        <div className="mb-6">
          <p className="text-sm text-accent">
            Shared knowledge, lasting impact
          </p>
          <h2 id="rankings-title" className="mt-2 text-2xl font-semibold">
            Department Top 10
          </h2>
          <p className="mt-2 text-sm text-muted">
            Ranked by published notes in each department. Ties use name, then a
            stable profile identifier.
          </p>
        </div>
        <div className="grid items-start gap-6 lg:grid-cols-2 xl:grid-cols-3">
          {rankings.slice(0, 6).map((de) => (
            <Reveal key={de.id}>
              <section className="glass-panel overflow-hidden p-6">
                <h3 className="text-lg font-semibold">{de.name}</h3>
                <ol className="mt-5 space-y-2">
                    {de.leaders.map((c, i) => (
                      <li
                        key={c.id}
                        className={`rank-row flex items-center gap-3 rounded-xl p-3 ${i < 3 ? "bg-accent/7" : ""}`}
                        style={{ animationDelay: `${Math.min(i, 5) * 35}ms` }}
                      >
                        <span
                          className={`w-5 text-sm font-semibold ${i < 3 ? "text-accent" : "text-muted"}`}
                        >
                          {c.rank}
                        </span>
                        <Avatar
                          name={c.name}
                          id={c.id}
                          version={c.avatar_version}
                          size={36}
                        />
                        <span className="min-w-0 flex-1 break-words text-sm font-medium">
                          {c.name}
                        </span>
                        <span className="shrink-0 text-xs text-muted">
                          {c.notes} {c.notes === 1 ? "note" : "notes"}
                        </span>
                      </li>
                    ))}
                  </ol>
              </section>
            </Reveal>
          ))}
        </div>
        {!rankings.length && (
          <p className="glass-panel p-6 text-muted">
            Departments will appear here as the catalogue grows.
          </p>
        )}
        <nav
          className="mt-5 flex gap-5 text-sm"
          aria-label="Department ranking pages"
        >
          {departmentPage > 1 && (
            <Link
              href={href({ departmentsPage: String(departmentPage - 1) })}
              className="text-accent"
            >
              Previous departments
            </Link>
          )}
          {rankings.length > 6 && (
            <Link
              href={href({ departmentsPage: String(departmentPage + 1) })}
              className="text-accent"
            >
              More departments →
            </Link>
          )}
        </nav>
      </section>
      <section aria-labelledby="directory-title">
        <h2 id="directory-title" className="text-2xl font-semibold">
          All Contributors
        </h2>
        <form
          className="glass-panel mt-5 grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto]"
          action="/contributors"
        >
          <input type="hidden" name="departmentsPage" value={departmentPage} />
          <label className="text-sm">
            Search by name
            <SearchSuggestions kind="contributors" initialValue={q}
              className="vip-input mt-2 w-full" placeholder="Find a contributor" />
          </label>
          <label className="text-sm">
            Department
            <select
              name="department"
              defaultValue={department}
              className="vip-input mt-2"
            >
              <option value="">All departments</option>
              {activeDepartments.map((de) => (
                <option key={de.id} value={de.id}>
                  {de.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Sort by
            <select name="sort" defaultValue={sort} className="vip-input mt-2">
              <option value="notes">Most notes</option>
              <option value="name">Name A–Z</option>
            </select>
          </label>
          <button className="min-h-11 self-end rounded-xl bg-accent-fill px-5 py-3 font-medium text-white">
            Apply
          </button>
        </form>
        <div
          key={`${q}-${department}-${sort}-${page}`}
          className="directory-results mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {people.slice(0, 24).map((c) => (
            <article
              key={c.id}
              className="glass-panel interactive-card flex items-start gap-4 p-5"
            >
              <Avatar
                name={c.name}
                id={c.id}
                version={c.avatar_version}
                size={48}
              />
              <div className="min-w-0">
                <h3 className="break-words font-semibold">{c.name}</h3>
                <p className="mt-1 break-words text-xs leading-relaxed text-muted">
                  {c.departments?.join(" · ") || "Department not specified"}
                </p>
                <p className="mt-3 text-sm font-medium text-accent">
                  {c.notes} published {c.notes === 1 ? "note" : "notes"}
                </p>
              </div>
            </article>
          ))}
        </div>
        {!people.length && (
          <p className="glass-panel mt-6 p-8 text-muted">
            No contributors match these filters.
          </p>
        )}
        <nav
          aria-label="Contributor directory pages"
          className="mt-6 flex items-center gap-6 text-sm"
        >
          {page > 1 && (
            <Link
              href={href({ page: String(page - 1) })}
              className="text-accent"
            >
              Previous
            </Link>
          )}
          <span className="text-muted">Page {page}</span>
          {people.length > 24 && (
            <Link
              href={href({ page: String(page + 1) })}
              className="text-accent"
            >
              Next →
            </Link>
          )}
        </nav>
      </section>
    </div>
  );
}
export default function Contributors(props: { searchParams: Promise<Params> }) {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6">
      <Suspense fallback={<Loading />}>
        <Content {...props} />
      </Suspense>
    </main>
  );
}

