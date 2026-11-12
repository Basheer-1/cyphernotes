import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicCatalogue, publicResult } from "@/lib/browse/data";
import {
  BrowseLoading,
  BrowseUnavailable,
} from "@/components/browse/note-cards";
export const metadata = { title: "Explore courses" };
async function Directory({ params }: { params: Promise<{ mode: string }> }) {
  const { mode } = await params;
  if (!["semester", "department", "subject", "lecturer"].includes(mode))
    notFound();
  if (mode === "semester")
    return (
      <DirectoryCards
        title="Browse by semester"
        items={Array.from({ length: 8 }, (_, i) => ({
          id: String(i + 1),
          title: `Semester ${i + 1}`,
          detail: "View published course notes",
          href: `/browse?semester=${i + 1}`,
        }))}
      />
    );
  const catalogue = await publicResult(getPublicCatalogue);
  if (!catalogue) return <BrowseUnavailable />;
  if (mode === "lecturer")
    return (
      <DirectoryCards
        title="Browse by lecturer"
        items={catalogue.lecturers.map((name) => ({
          id: name,
          title: name,
          detail: "View this lecturer’s published notes",
          href: `/browse?lecturer=${encodeURIComponent(name)}`,
        }))}
      />
    );
  const { departments, subjects } = catalogue;
  const names = new Map(departments.map((d) => [d.id, d.name]));
  const items =
    mode === "department"
      ? departments.map((d) => ({
          id: d.id,
          title: d.name,
          detail: "Explore published notes in this department",
          href: `/browse?department=${d.id}`,
        }))
      : [...subjects].sort((a,b)=>a.code.localeCompare(b.code,undefined,{numeric:true}) || a.name.localeCompare(b.name)).map((s) => ({
          id: s.id,
          title: `${s.code} — ${s.name}`,
          detail: `${names.get(s.department_id) ?? ""} · Semester ${s.semester}`,
          href: `/browse?subject=${s.id}`,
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
          No courses have been added yet.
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
