import { Suspense } from "react";
import Link from "next/link";
import { requireStaff } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { getCatalogue } from "@/lib/catalogue/data";
import { logout } from "@/app/(site)/login/actions";
export const metadata = { title: "Staff workspace" };
async function Workspace({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const staff = await requireStaff();
  const params = await searchParams;
  const parsed = Number(params.page ?? 1);
  const page =
    Number.isInteger(parsed) && parsed >= 1 && parsed <= 10000 ? parsed : 1;
  const db = await createClient();
  let query = db
    .from("notes")
    .select("id,title,status,subject_id,updated_at")
    .order("updated_at", { ascending: false })
    .order("id");
  if (staff.role !== "admin") query = query.eq("contributor_id", staff.user.id);
  const { data, error } = await query.range((page - 1) * 20, page * 20);
  if (error) throw new Error("Unable to load notes. Please retry.");
  const catalogue = await getCatalogue();
  const notes = data.slice(0, 20);
  return (
    <div className="space-y-6">
      <section className="glass-panel p-6 sm:p-10">
        <p className="text-sm font-medium text-accent capitalize">
          {staff.role}
        </p>
        <h1 className="mt-3 font-heading text-3xl font-bold">
          Staff workspace
        </h1>
        <p className="mt-4 break-words text-muted">
          Manage your notes, PDFs and drafts. Signed in as {staff.user.email}
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-5">
          <Link
            href="/staff/notes/new"
            className="inline-flex min-h-11 items-center rounded-xl bg-accent-fill px-5 py-3 font-medium text-white"
          >
            New draft
          </Link>
          {staff.role === "admin" && (
            <Link href="/admin" className="text-accent">
              Admin dashboard
            </Link>
          )}
          <form action={logout}>
            <button className="min-h-11 rounded-xl border border-line bg-surface-solid px-5 py-3">
              Sign out
            </button>
          </form>
        </div>
      </section>
      <section
        className="glass-panel p-6 sm:p-10"
        aria-labelledby="notes-heading"
      >
        <h2 id="notes-heading" className="font-heading text-xl font-semibold">
          {staff.role === "admin" ? "All notes" : "Your notes"}
        </h2>
        <p className="mt-2 text-sm text-muted">
          Drafts remain private. Only administrators can publish reviewed page
          images.
        </p>
        {notes.length ? (
          <ul className="mt-6 divide-y divide-line">
            {notes.map((note) => {
              const subject = catalogue.subjects.find(
                (s) => s.id === note.subject_id,
              );
              return (
                <li key={note.id} className="py-5">
                  <Link
                    href={`/staff/notes/${note.id}`}
                    className="break-words font-medium text-foreground hover:text-accent"
                  >
                    {note.title}
                  </Link>
                  <p className="mt-2 text-sm text-muted">
                    {subject
                      ? `${subject.code} · Semester ${subject.semester}`
                      : "Subject"}{" "}
                    · <span className="capitalize">{note.status}</span>
                  </p>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-6 text-muted">
            No notes on this page. Create your first draft to get started.
          </p>
        )}
        <nav
          aria-label="Note pages"
          className="mt-6 flex items-center gap-6 text-sm"
        >
          {page > 1 && (
            <Link href={`/staff?page=${page - 1}`} className="text-accent">
              Previous
            </Link>
          )}
          <span className="text-muted">Page {page}</span>
          {data.length > 20 && (
            <Link href={`/staff?page=${page + 1}`} className="text-accent">
              Next
            </Link>
          )}
        </nav>
      </section>
    </div>
  );
}
export default function StaffPage(props: {
  searchParams: Promise<{ page?: string }>;
}) {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-16">
      <Suspense fallback={<p>Checking staff access…</p>}>
        <Workspace {...props} />
      </Suspense>
    </main>
  );
}
