export function applicationInput(form: FormData) {
  const raw = form.get("phone"),
    why = form.get("reason");
  if (typeof raw !== "string" || !/^03[0-9]{9}$/.test(raw))
    return null;
  // Keep the 11-digit local format in the UI, normalize for existing backend storage.
  const phone = `+92${raw.slice(1)}`;
  const reason = typeof why === "string" ? why.trim() : "";
  if (
    reason.length > 1000 ||
    /[\x00-\x1f\x7f]/.test(reason)
  )
    return null;
  return { phone, reason };
}
