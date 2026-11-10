import type { ForumStatus } from "@/lib/forum/types";
import { forumDate } from "@/lib/forum/types";
export function Restriction({ status }: { status: ForumStatus }) {
  return status.restriction ? (
    <div
      role="status"
      className="rounded-xl border border-line bg-accent/5 p-5 text-sm"
    >
      <p className="font-medium">
        Posting is restricted{" "}
        {status.restriction.until
          ? `until ${forumDate(status.restriction.until)} (Pakistan time)`
          : "until an administrator removes the restriction"}
        .
      </p>
      <p className="mt-2 break-words text-muted">{status.restriction.reason}</p>
      <p className="mt-2 text-muted">
        You can still read discussions and access your notes.
      </p>
    </div>
  ) : null;
}
