import { ActionForm } from "@/components/staff/action-form";
import { moderateForum, removeOwnPost } from "@/app/(site)/forum/actions";
export function Moderation({
  target,
  kind,
  hidden = false,
  locked = false,
  pinned = false,
}: {
  target: string;
  kind: "thread" | "reply" | "member";
  hidden?: boolean;
  locked?: boolean;
  pinned?: boolean;
}) {
  const options =
    kind === "member"
      ? [
          ["timeout", "Timeout"],
          ["ban", "Ban from posting"],
          ["unban", "Remove restriction"],
        ]
      : kind === "reply"
        ? [
            [
              hidden ? "restore_reply" : "hide_reply",
              hidden ? "Restore reply" : "Delete reply (hide from public)",
            ],
          ]
        : [
            [pinned ? "unpin" : "pin", pinned ? "Unpin" : "Pin"],
            [locked ? "unlock" : "lock", locked ? "Unlock" : "Lock"],
            [
              hidden ? "restore_thread" : "hide_thread",
              hidden ? "Restore discussion" : "Delete discussion (hide from public)",
            ],
          ];
  return (
    <details className="mt-4 rounded-xl border border-line p-3 text-sm">
      <summary className="cursor-pointer py-1 font-medium text-accent">
        {kind === "member" ? "Moderate member" : "Moderator controls"}
      </summary>
      <div className="pt-4">
        <ActionForm action={moderateForum} label="Apply moderation">
          <input type="hidden" name="target" value={target} />
          <label className="block">
            Action
            <select name="operation" className="vip-input mt-2">
              {options.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {kind === "member" && (
            <label className="block">
              Timeout length
              <select
                name="minutes"
                defaultValue="60"
                className="vip-input mt-2"
              >
                <option value="15">15 minutes</option>
                <option value="60">1 hour</option>
                <option value="1440">1 day</option>
                <option value="10080">7 days</option>
              </select>
            </label>
          )}
          <label className="block">
            Reason
            <input
              name="reason"
              required
              minLength={5}
              maxLength={500}
              className="vip-input mt-2"
            />
          </label>
        </ActionForm>
      </div>
    </details>
  );
}
export function OwnRemoval({
  id,
  reply = false,
}: {
  id: string;
  reply?: boolean;
}) {
  return (
    <details className="mt-4 text-sm">
      <summary className="cursor-pointer text-muted">
        Delete your {reply ? "reply" : "discussion"}
      </summary>
      <div className="pt-3">
        <ActionForm
          action={removeOwnPost}
          label={reply ? "Delete reply" : "Delete discussion"}
          confirm="Delete this from public view? The moderation audit record remains, and a moderator can restore it."
        >
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="reply" value={String(reply)} />
        </ActionForm>
      </div>
    </details>
  );
}
