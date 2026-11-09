/** Public labels only; never render email addresses or Auth metadata here. */
export function NoteAttribution({
  lecturerNames = [],
  contributorName = "",
}: {
  lecturerNames?: string[];
  contributorName?: string;
}) {
  if (!lecturerNames.length && !contributorName) return null;
  return (
    <dl className="mt-4 space-y-2 break-words text-sm text-muted">
      {lecturerNames.length > 0 && (
        <div>
          <dt className="inline font-medium text-foreground">
            {lecturerNames.length === 1 ? "Lecturer" : "Lecturers"}:{" "}
          </dt>
          <dd className="inline">{lecturerNames.join(" · ")}</dd>
        </div>
      )}
      {contributorName && (
        <div>
          <dt className="inline font-medium text-foreground">
            Contributed by:{" "}
          </dt>
          <dd className="inline">{contributorName}</dd>
        </div>
      )}
    </dl>
  );
}
