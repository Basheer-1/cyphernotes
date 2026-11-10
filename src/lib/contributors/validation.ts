export function applicationInput(form: FormData) {
  const raw = form.get("phone"),
    why = form.get("reason");
  if (typeof raw !== "string" || raw.length > 40 || /[^+0-9 ()-]/.test(raw))
    return null;
  const phone = raw.replace(/[ ()-]/g, "");
  const reason = typeof why === "string" ? why.trim() : "";
  if (
    !/^\+[1-9][0-9]{7,14}$/.test(phone) ||
    reason.length > 1000 ||
    /[\x00-\x1f\x7f]/.test(reason)
  )
    return null;
  return { phone, reason };
}
