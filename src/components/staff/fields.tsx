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
  note?: {
    assigned_lecturer_names?: string[];
    lecturer_names?: string[];
    contributor_name?: string;
  };
}) {
  return (
    <>
      <label className="block text-sm font-medium">
        Lecturers <span className="text-muted">(optional)</span>
        <input
          name="lecturer_names"
          maxLength={610}
          defaultValue={note?.assigned_lecturer_names?.join("; ")}
          className={inputClass}
          aria-describedby="lecturer-help"
          placeholder="Dr. Ahmed; Dr. Fatima"
        />
      </label>
      <p id="lecturer-help" className="text-sm text-muted">
        Assign up to five lecturers to this note, separated by semicolons. Leave
        blank to use the subject catalogue lecturers.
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
    assigned_lecturer_names?: string[];
    lecturer_names?: string[];
    contributor_name?: string;
    is_sensitive?: boolean;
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
      <fieldset className="rounded-xl border border-line p-4">
        <legend className="px-1 text-sm font-semibold">Who can open this note?</legend>
        <label className="mt-2 flex items-start gap-3 text-sm">
          <input type="checkbox" name="is_sensitive" value="on"
            defaultChecked={note?.is_sensitive === true} className="mt-1 h-4 w-4" />
          <span>
            <strong>Verified students only</strong> — original revision notes, course
            summaries and learning resources shared with registered SMIU students.
          </span>
        </label>
        <p className="mt-2 text-xs leading-5 text-muted">
          Everyone can see the title, description and tags in search. Only
          Student Card-approved SMIU accounts can open the pages.
          Upload only original work or materials you have permission to share.
          Confidential, restricted or unreleased assessment materials are not permitted.
        </p>
      </fieldset>
      <p className="text-sm text-muted">Contributor credit comes from your verified student profile. Lecturer names are inherited from the subject catalogue.</p>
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
