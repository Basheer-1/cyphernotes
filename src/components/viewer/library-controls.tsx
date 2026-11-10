import { setLibraryFlag } from "@/app/(site)/profile/library/actions";

export function LibraryControls({
  noteId,
  saved,
  completed,
}: {
  noteId: string;
  saved: boolean;
  completed: boolean;
}) {
  return (
    <section aria-label="Personal notes library" className="glass-panel mb-5 flex flex-wrap items-center gap-3 p-4">
      <p className="w-full text-sm text-muted">Your private study library</p>
      {([
        ["saved", saved, "Bookmark note", "Remove bookmark"],
        ["completed", completed, "Mark completed", "Mark incomplete"],
      ] as const).map(([flag, active, enable, disable]) => (
        <form key={flag} action={setLibraryFlag}>
          <input type="hidden" name="note_id" value={noteId} />
          <input type="hidden" name="flag" value={flag} />
          <input type="hidden" name="value" value={String(!active)} />
          <button
            type="submit"
            aria-pressed={active}
            className="min-h-11 rounded-xl border border-line bg-surface-solid px-4 py-2 text-sm font-medium text-accent hover:border-accent"
          >
            {active ? disable : enable}
          </button>
        </form>
      ))}
    </section>
  );
}
