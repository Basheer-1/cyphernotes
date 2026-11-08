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
