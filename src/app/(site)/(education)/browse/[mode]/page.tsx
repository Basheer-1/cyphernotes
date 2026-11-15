import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicCatalogue, getNoteFilterFacets, publicResult } from "@/lib/browse/data";
import {
  BrowseLoading,
  BrowseUnavailable,
} from "@/components/browse/note-cards";
import { publicPageMetadata } from "@/lib/seo";
export async function generateMetadata({ params }: { params: Promise<{ mode: string }> }) {
  const { mode } = await params;
  if (!["semester", "department", "subject", "lecturer"].includes(mode)) notFound();
  return publicPageMetadata(`/browse/${mode}`, `Browse by ${mode}`, `Find published SMIU course notes organized by ${mode}. Free online study resources contributed by students.`);
}
async function Directory({ params }: { params: Promise<{ mode: string }> }) {
  const { mode } = await params;
  if (!["semester", "department", "subject", "lecturer"].includes(mode))
    notFound();
  // Use the same published-and-rendered note facets as the main Browse
  // filters. A catalogue entry alone does not make a category visible.
  const facets = await publicResult(getNoteFilterFacets);
  if (!facets) return <BrowseUnavailable />;
  const semesters = [...new Set(facets.map(row=>row.semester))].sort((a,b)=>a-b);
  if (mode === "semester")
    return <DirectoryCards title="Browse by semester" items={semesters.map(semester=>({
      id:String(semester),
      title:`Semester ${semester}`,
      detail:"View published course notes",
      href:`/browse?semester=${semester}`,
    }))}/>;

  // Avoid unnecessary catalogue reads for an empty notes database.
  if (!facets.length)
    return <DirectoryCards title={`Browse by ${mode}`} items={[]}/>;
  const catalogue = await publicResult(getPublicCatalogue);
  if (!catalogue) return <BrowseUnavailable />;
  const usedDepartmentIds = new Set(facets.map(row=>row.department_id));
  const usedSubjectIds = new Set(facets.map(row=>row.subject_id));
  const usedLecturers = new Set(facets.map(row=>row.lecturer_name).filter((name):name is string=>!!name));
  if (mode === "lecturer")
    return <DirectoryCards title="Browse by lecturer" items={[...usedLecturers].sort((a,b)=>a.localeCompare(b)).map(name=>({
      id:name,
      title:name,
      detail:"View this lecturer’s published notes",
      href:`/browse?lecturer=${encodeURIComponent(name)}`,
    }))}/>;

  const { departments, subjects } = catalogue;
  const names = new Map(departments.map(d=>[d.id,d.name]));
  const items = mode === "department"
    ? departments.filter(d=>usedDepartmentIds.has(d.id)).map(d=>({
        id:d.id,
        title:d.name,
        detail:"Explore published notes in this department",
        href:`/browse?department=${d.id}`,
      }))
    : subjects.filter(subject=>usedSubjectIds.has(subject.id))
      .sort((a,b)=>a.code.localeCompare(b.code,undefined,{numeric:true}) || a.name.localeCompare(b.name))
      .map(subject=>({
        id:subject.id,
        title:`${subject.code} — ${subject.name}`,
        detail:`${names.get(subject.department_id)??""} · Semester ${subject.semester}`,
        href:`/browse?subject=${subject.id}`,
      }));
  return <DirectoryCards title={`Browse by ${mode}`} items={items} />;
}
function DirectoryCards({
  title,
  items,
}: {
  title: string;
  items: { id: string; title: string; detail: string; href: string }[];
}) {
  return (
    <>
      <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
      <p className="mb-8 mt-3 text-muted">
        Choose a course category, or{" "}
        <Link className="text-accent" href="/browse">
          search all notes
        </Link>
        .
      </p>
      {items.length ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              className="glass-panel p-6 transition-colors hover:border-accent"
            >
              <h2 className="break-words text-xl font-semibold">
                {item.title}
              </h2>
              <p className="mt-3 text-sm text-muted">{item.detail}</p>
            </Link>
          ))}
        </div>
      ) : (
        <p className="glass-panel p-6 text-muted">
          No published notes are available in this category yet.
        </p>
      )}
    </>
  );
}
export default function DirectoryPage(props: {
  params: Promise<{ mode: string }>;
}) {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6">
      <Suspense fallback={<BrowseLoading />}>
        <Directory {...props} />
      </Suspense>
    </main>
  );
}

