"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import {
  studentId,
  candidateEmail,
  otpCode,
  GENERIC,
  FAILURE,
} from "../../../supabase/functions/student-auth/policy";
export type VerificationState = {
  message?: string;
  error?: string;
  sent?: boolean;
  retryAt?: number;
};
const cookieName = "cn-student-challenge";
async function broker(body: object) {
  const config = getSupabaseConfig(),
    key = process.env.STUDENT_BROKER_KEY;
  if (
    process.env.STUDENT_OTP_ENABLED !== "true" ||
    !config ||
    !key ||
    key.length < 32
  )
    return null;
  const r = await fetch(`${config.url}/functions/v1/student-auth`, {
    method: "POST",
    headers: {
      apikey: config.key,
      "Content-Type": "application/json",
      "x-student-broker-key": key,
    },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  // Keep public-facing errors distinct: a broker outage must never be
  // mislabeled as an incorrect password, and DEVICE_LIMIT must be actionable.
  if (r.ok || (body && "op" in body && body.op === "password" &&
      (r.status === 409 || r.status === 503))) {
    return await r.json();
  }
  return null;
}
const passwordError = (value: FormDataEntryValue | null) =>
  typeof value !== "string" || value.length < 12 || value.length > 128
    ? "Use a password of 12–128 characters."
    : null;

export async function signInStudentPassword(
  _state: VerificationState,
  form: FormData,
): Promise<VerificationState> {
  const id = studentId(form.get("student_id"));
  const password = form.get("password");
  if (!id || typeof password !== "string" || password.length > 1024 || !password)
    return { error: "Invalid Student ID or password." };
  try {
    const result = await broker({ op: "password", studentId: id, password });
    if (result?.error === "DEVICE_LIMIT")
      return { error: "Maximum 4 devices reached. Sign out a previous device in Profile > Active devices, then retry. If no device remains signed in, contact support to revoke abandoned sessions." };
    if (result?.error === "Login temporarily unavailable." ||
        result?.error === "Sign-in temporarily unavailable.")
      return { error: "Sign-in service is temporarily unavailable. Your password may be correct; retry shortly." };
    if (!result?.session) return { error: "Invalid Student ID or password. Use password recovery if needed." };
    const db = await createClient();
    const { data: session, error: sessionError } = await db.auth.setSession(result.session);
    if (sessionError || !session.user) return { error: "Unable to sign in. Try password recovery." };
    const { data: granted, error: grantError } = await db.rpc("register_student_password_session");
    if (grantError || granted !== true) {
      await db.auth.signOut({ scope: "local" });
      return { error: "Access not available. Contact support if your student account needs verification." };
    }
    const { data: verification } = await db.rpc("student_verification_status");
    revalidatePath("/", "layout");
    redirect(verification?.status === "verified" ? "/" : "/profile/verification");
  } catch (e) {
    // Next.js redirects are thrown by design; never turn successful login into an error.
    if (e && typeof e === "object" && "digest" in e && String(e.digest).startsWith("NEXT_REDIRECT")) throw e;
    return { error: "Sign-in temporarily unavailable. Please try again later." };
  }
}

export async function sendStudentOtp(
  _state: VerificationState,
  form: FormData,
): Promise<VerificationState> {
  const id = studentId(form.get("student_id"));
  if (!id) return { error: "Enter your Student ID in the displayed format." };
  let result;
  try {
    const rawEmail = form.get("email");
    const email = rawEmail ? candidateEmail(rawEmail) : null;
    if (rawEmail && !email)
      return {
        error: "Enter a valid email or leave it blank for returning login.",
      };
    result = await broker({ op: "send", studentId: id, email });
  } catch {
    return {
      error: "Verification is temporarily unavailable. Please try later.",
    };
  }
  if (!result?.challenge)
    return {
      error:
        "Student registration is awaiting release approval and email configuration.",
    };
  (await cookies()).set(cookieName, result.challenge, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 300,
  });
  return { sent: true, message: GENERIC, retryAt: Date.now() + 60000 };
}
export async function verifyStudentOtp(
  _state: VerificationState,
  form: FormData,
): Promise<VerificationState> {
  const code = otpCode(form.get("code"));
  const challenge = (await cookies()).get(cookieName)?.value;
  if (!code || !challenge) return { error: FAILURE };
  const requestedPassword = form.get("new_password");
  const invalid = passwordError(requestedPassword);
  if (invalid) return { error: invalid };
  if (requestedPassword !== form.get("confirm_password"))
    return { error: "Passwords do not match." };
  let nextPath = "/profile/verification";
  try {
    const result = await broker({ op: "verify", challenge, code });
    if (!result?.session) return { error: FAILURE };
    const db = await createClient();
    const { error } = await db.auth.setSession(result.session);
    if (error) return { error: FAILURE };
    const { error: changeError } = await db.auth.updateUser({ password: requestedPassword as string });
    if (changeError) return { error: "Unable to set password. Request another code and try again." };
    (await cookies()).delete(cookieName);
    const { data: verification } = await db.rpc("student_verification_status");
    if (verification?.status === "verified") nextPath = "/";
  } catch {
    return { error: FAILURE };
  }
  revalidatePath("/", "layout");
  redirect(nextPath);
}
export async function studentLogout(form: FormData) {
  const db = await createClient();
  const all = form.get("all") === "true";
  // This RPC now revokes grants AND deletes the caller's GoTrue auth.sessions
  // rows, releasing device slots and cascading to refresh tokens. A second
  // remote GoTrue /logout after this deletion would fail on a revoked session.
  const { error: revokeError } =
    await db.rpc("revoke_student_sessions", { p_all: all });
  if (revokeError) {
    // Fall back to the native SDK's sign-out, but do not incorrectly report
    // successful revocation if both the database and Auth sign-out failed.
    console.warn("student_session_revoke_failed", {
      code: revokeError.code ?? "unknown",
      all,
    });
    const { error: signoutError } = await db.auth.signOut({
      scope: all ? "global" : "local",
    });
    if (signoutError && signoutError.name !== "AuthSessionMissingError") {
      throw new Error("Unable to sign out. Please retry.");
    }
  }
  // Clear all Supabase SSR cookie chunks after verified server revocation,
  // including stale sessions whose refresh token is no longer valid.
  const store = await cookies();
  for (const cookie of store.getAll()) {
    if (/^sb-[a-z0-9]+-auth-token(?:\.\d+)?$/.test(cookie.name)) {
      store.delete(cookie.name);
    }
  }
  store.delete(cookieName);
  revalidatePath("/", "layout");
  redirect("/verify");
}

export async function requestStudentRecovery(
  _state: VerificationState,
  form: FormData,
): Promise<VerificationState> {
  const id = studentId(form.get("student_id")),
    email = candidateEmail(form.get("email"));
  const details =
    typeof form.get("details") === "string"
      ? String(form.get("details")).trim()
      : "";
  if (
    !id ||
    !email ||
    details.length < 10 ||
    details.length > 2000 ||
    /[\x00-\x1f\x7f]/.test(details)
  )
    return {
      error:
        "Check the Student ID, contact email and explanation (10–2,000 characters).",
    };
  try {
    const result = await broker({
      op: "recover",
      studentId: id,
      email,
      details,
    });
    return result?.message
      ? { message: result.message }
      : {
          error:
            "Recovery is not available yet. Use the public Contact page for support.",
        };
  } catch {
    return {
      error: "Recovery is temporarily unavailable. Use Contact for support.",
    };
  }
}
