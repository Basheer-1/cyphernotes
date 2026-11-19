export type StaffRole = "admin" | "contributor" | "university_admin";
export function isStaffRole(role: unknown): role is StaffRole {
  return role === "admin" || role === "contributor" || role === "university_admin";
}

export function readLoginInput(form: FormData) {
  const emailValue = form.get("email");
  const password = form.get("password");
  if (typeof emailValue !== "string" || typeof password !== "string")
    return null;
  const email = emailValue.trim();
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 254 ||
    !password ||
    password.length > 1024
  )
    return null;
  // Do not trim passwords: whitespace may be part of the actual credential.
  return { email, password };
}
