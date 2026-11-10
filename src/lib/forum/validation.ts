export const forumActions = [
  "pin",
  "unpin",
  "lock",
  "unlock",
  "hide_thread",
  "restore_thread",
  "hide_reply",
  "restore_reply",
  "ban",
  "timeout",
  "unban",
  "clear",
] as const;
export function validMessage(
  value: unknown,
  min: number,
  max: number,
): value is string {
  return (
    typeof value === "string" &&
    value.trim().length >= min &&
    value.trim().length <= max &&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)
  );
}
