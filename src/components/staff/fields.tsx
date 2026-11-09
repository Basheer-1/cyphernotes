import type { Department, Subject } from "@/lib/catalogue/data";
export const inputClass =
  "mt-2 min-h-11 w-full rounded-xl border border-line bg-background px-4 py-3 text-foreground";
export function SubjectOptions({
  subjects,
  departments,
}: {
  subjects: Subject[];
  departments: Department[];
}) {
  return (
    <>
      {subjects.map((subject) => (
        <option key={subject.id} value={subject.id}>
          {departments.find((d) => d.id === subject.department_id)?.name} ·
          Semester {subject.semester} · {subject.code} — {subject.name}
        </option>
      ))}
    </>
  );
}
export function AttributionFields({
  note,
}: {
  note?: { lecturer_names?: string[]; contributor_name?: string };
}) {
  return (
    <>
      <label className="block text-sm font-medium">
        Lecturer names <span className="text-muted">(optional)</span>
        <input
          name="lecturer_names"
          maxLength={610}
          defaultValue={note?.lecturer_names?.join("; ")}
          className={inputClass}
          aria-describedby="lecturers-help"
          placeholder="Dr. Ayesha Khan; Mr. Ali Ahmed"
        />
      </label>
      <p id="lecturers-help" className="text-sm text-muted">
        Names for these notes, not the entire course. Separate multiple names
        with semicolons; up to 5 names, 120 characters each.
      </p>
      <label className="block text-sm font-medium">
        Contributor credit name <span className="text-muted">(optional)</span>
        <input
          name="contributor_name"
          maxLength={120}
          defaultValue={note?.contributor_name}
          className={inputClass}
          aria-describedby="credit-help"
          placeholder="Your public name"
        />
      </label>
      <p id="credit-help" className="text-sm text-muted">
        Shown publicly after publishing. Use a name you have permission to
        publish. This does not change account ownership or permissions.
      </p>
    </>
  );
}
export function NoteFields({
  subjects,
  departments,
  note,
}: {
  subjects: Subject[];
  departments: Department[];
  note?: {
    title: string;
    description: string;
    subject_id: string;
    tags?: string[];
    lecturer_names?: string[];
    contributor_name?: string;
  };
}) {
  return (
    <>
      <label className="block text-sm font-medium">
        Title
        <input
          name="title"
          required
          maxLength={200}
          defaultValue={note?.title}
          className={inputClass}
        />
      </label>
      <label className="block text-sm font-medium">
        Subject
        <select
          name="subject_id"
          required
          defaultValue={note?.subject_id ?? ""}
          className={inputClass}
        >
          <option value="" disabled>
            Select a subject
          </option>
          <SubjectOptions subjects={subjects} departments={departments} />
        </select>
      </label>
      <AttributionFields note={note} />
      <label className="block text-sm font-medium">
        Tags <span className="text-muted">(optional)</span>
        <input
          name="tags"
          maxLength={270}
          defaultValue={note?.tags?.join(", ")}
          className={inputClass}
          aria-describedby="tags-help"
          placeholder="programming, loops, revision"
        />
      </label>
      <p id="tags-help" className="text-sm text-muted">
        Separate tags with commas. Up to 8 tags, 32 characters each. Tags become
        searchable after publishing.
      </p>
      <label className="block text-sm font-medium">
        Description{" "}
        <span className="text-muted">(optional, up to 4,000 characters)</span>
        <textarea
          name="description"
          rows={4}
          maxLength={4000}
          defaultValue={note?.description}
          className={inputClass}
        />
      </label>
    </>
  );
}
