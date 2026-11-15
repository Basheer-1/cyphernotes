import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/staff";
import {
  getCatalogue,
  type Department,
  type Subject,
} from "@/lib/catalogue/data";
import { ActionForm } from "@/components/staff/action-form";
import { inputClass } from "@/components/staff/fields";
import { saveDepartment, saveSubject, linkSharedCourse, updateSharedCourse, deleteCatalogueItem } from "./actions";
export const metadata = { title: "Manage catalogue" };
function DepartmentFields({ department }: { department?: Department }) {
  return (
    <>
      {department && <input type="hidden" name="id" value={department.id} />}
      <label className="block text-sm font-medium">
        Department name
        <input
          name="name"
          required
          maxLength={120}
          defaultValue={department?.name}
          className={inputClass}
        />
      </label>
      <label className="block text-sm font-medium">
        Slug{" "}
        <span className="text-muted">
          (lowercase words separated by hyphens)
        </span>
        <input
          name="slug"
          required
          maxLength={120}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          defaultValue={department?.slug}
          className={inputClass}
        />
      </label>
    </>
  );
}
function SubjectFields({
  departments,
  subject,
}: {
  departments: Department[];
  subject?: Subject;
}) {
  return (
    <>
      {subject && <input type="hidden" name="id" value={subject.id} />}
      <label className="block text-sm font-medium">
        Subject name
        <input
          name="name"
          required
          maxLength={160}
          defaultValue={subject?.name}
          className={inputClass}
        />
      </label>
      <label className="block text-sm font-medium">
        Subject code
        <input
          name="code"
          required
          maxLength={32}
          defaultValue={subject?.code}
          className={inputClass}
        />
      </label>
      <label className="block text-sm font-medium">
        Lecturer names <span className="text-muted">(optional)</span>
        <input
          name="lecturer_names"
          maxLength={610}
          defaultValue={subject?.lecturer_names?.join("; ")}
          className={inputClass}
          aria-describedby={`lecturers-help-${subject?.id ?? "new"}`}
          placeholder="Dr. Ayesha Khan; Mr. Ali Ahmed"
        />
      </label>
      <p
        id={`lecturers-help-${subject?.id ?? "new"}`}
        className="text-sm text-muted"
      >
        Up to 5 names. The same lecturer may teach across departments, but cannot be entered twice in one offering.
      </p>
      <label className="block text-sm font-medium">
        Department
        <select
          name="department_id"
          required
          defaultValue={subject?.department_id ?? ""}
          className={inputClass}
        >
          <option value="" disabled>
            Select a department
          </option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium">
        Semester
        <select
          name="semester"
          required
          defaultValue={subject?.semester ?? 1}
          className={inputClass}
        >
          {Array.from({ length: 8 }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
function DeleteItem({
  id,
  table,
}: {
  id: string;
  table: "subjects" | "departments";
}) {
  return (
    <div className="mt-5">
      <ActionForm
        action={deleteCatalogueItem}
        label="Delete item"
        confirm="Delete this catalogue item? Items that are still in use cannot be deleted."
      >
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="table" value={table} />
      </ActionForm>
    </div>
  );
}
async function Catalogue() {
  await requireAdmin();
  const { departments, subjects, courses } = await getCatalogue();
  return (
    <div className="space-y-6">
      <section className="glass-panel p-6 sm:p-10">
        <Link href="/admin" className="text-sm text-accent">
          Back to dashboard
        </Link>
        <h1 className="mt-5 font-heading text-3xl font-bold">
          Manage catalogue
        </h1>
        <p className="mt-4 text-muted">
          Existing departments and course offerings cannot be added twice. Reuse shared courses across departments instead of creating copies.
        </p>
      </section>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="glass-panel p-6 sm:p-8">
          <h2 className="mb-6 font-heading text-xl font-semibold">
            Add department
          </h2>
          <p className="mb-3 text-sm text-muted">Duplicate names and slugs are blocked, including differences in capitalization or surrounding spaces.</p>
          <ActionForm action={saveDepartment} label="Add department">
            <DepartmentFields />
          </ActionForm>
        </section>
        <section className="glass-panel p-6 sm:p-8">
          <h2 className="mb-6 font-heading text-xl font-semibold">
            Add subject
          </h2>
          <p className="mb-3 text-sm text-muted">Course codes must be unique within each department and semester. Link an existing course below if it is taught in another department.</p>
          {departments.length ? (
            <ActionForm action={saveSubject} label="Add subject">
              <SubjectFields departments={departments} />
            </ActionForm>
          ) : (
            <p className="text-muted">Add a department first.</p>
          )}
        </section>
      </div>
      <section className="glass-panel p-6 sm:p-8">
        <h2 className="font-heading text-xl font-semibold">Link existing shared course</h2>
        <p className="mt-2 mb-4 text-sm text-muted">
          Reuse an existing course without a duplicate. Each department has its own semester and lecturers.
        </p>
        {courses.length > 0 && departments.length > 0 ? (
          <ActionForm action={linkSharedCourse} label="Link shared course">
            <label className="block text-sm font-medium">
              Existing course
              <select name="course_id" defaultValue="" required className={inputClass}>
                <option value="" disabled>Select course</option>
                {courses.map(c => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium">
              Department
              <select name="department_id" defaultValue="" required className={inputClass}>
                <option value="" disabled>Select department</option>
                {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium">
              Semester
              <select name="semester" defaultValue="1" required className={inputClass}>
                {Array.from({ length: 8 }, (_, i) =>
                  <option key={i + 1} value={i + 1}>Semester {i + 1}</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium">
              Lecturers (optional, separated by semicolons)
              <input name="lecturer_names" maxLength={610} className={inputClass}
                placeholder="Sir Ameen; Sir Ahmed" />
            </label>
          </ActionForm>
        ) : <p className="text-muted">Add a department and course first.</p>}
      </section>
      <section className="glass-panel p-6 sm:p-8">
        <h2 className="font-heading text-xl font-semibold">Shared courses ({courses.length})</h2>
        <p className="mt-2 text-sm text-muted">Edits here update linked offerings without changing lecturers, semesters or notes.</p>
        <div className="mt-5 space-y-3">
          {courses.map(c => (
            <details key={c.id} className="rounded-xl border border-line p-4">
              <summary className="cursor-pointer font-medium">{c.code} — {c.name}</summary>
              <div className="mt-5">
                <ActionForm action={updateSharedCourse} label="Save shared course">
                  <input type="hidden" name="course_id" value={c.id} />
                  <label className="block text-sm font-medium">
                    Course code
                    <input name="code" required maxLength={32} defaultValue={c.code} className={inputClass} />
                  </label>
                  <label className="block text-sm font-medium">
                    Course name
                    <input name="name" required maxLength={160} defaultValue={c.name} className={inputClass} />
                  </label>
                </ActionForm>
              </div>
            </details>
          ))}
        </div>
      </section>
      <section className="glass-panel p-6 sm:p-10">
        <h2 className="font-heading text-xl font-semibold">
          Departments ({departments.length})
        </h2>
        {!departments.length && (
          <p className="mt-4 text-muted">No departments yet.</p>
        )}
        <div className="mt-5 space-y-3">
          {departments.map((d) => (
            <details key={d.id} className="rounded-xl border border-line p-4">
              <summary className="cursor-pointer break-words font-medium">
                {d.name}
              </summary>
              <div className="mt-5">
                <ActionForm action={saveDepartment} label="Save department">
                  <DepartmentFields department={d} />
                </ActionForm>
                <DeleteItem id={d.id} table="departments" />
              </div>
            </details>
          ))}
        </div>
      </section>
      <section className="glass-panel p-6 sm:p-10">
        <h2 className="font-heading text-xl font-semibold">
          Department course offerings ({subjects.length})
        </h2>
        {!subjects.length && (
          <p className="mt-4 text-muted">No subjects yet.</p>
        )}
        <div className="mt-5 space-y-3">
          {subjects.map((s) => (
            <details key={s.id} className="rounded-xl border border-line p-4">
              <summary className="cursor-pointer break-words font-medium">
                {s.code} — {s.name}
                <span className="ml-3 text-sm font-normal text-muted">
                  Semester {s.semester} ·{" "}
                  {departments.find((d) => d.id === s.department_id)?.name}
                </span>
              </summary>
              <div className="mt-5">
                <ActionForm action={saveSubject} label="Save subject">
                  <SubjectFields departments={departments} subject={s} />
                </ActionForm>
                <DeleteItem id={s.id} table="subjects" />
              </div>
            </details>
          ))}
        </div>
        {subjects.length === 1000 && (
          <p className="mt-4 text-sm text-muted">
            Showing the first 1,000 offerings.
          </p>
        )}
      </section>
    </div>
  );
}
export default function CataloguePage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-16">
      <Suspense fallback={<p>Loading catalogue…</p>}>
        <Catalogue />
      </Suspense>
    </main>
  );
}
