"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import {
  studentId,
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
  return r.ok ? await r.json() : null;
}
export async function sendStudentOtp(
  _state: VerificationState,
  form: FormData,
): Promise<VerificationState> {
  const id = studentId(form.get("student_id"));
  if (!id) return { error: "Enter your Student ID in the displayed format." };
  let result;
  try {
    result = await broker({ op: "send", studentId: id });
  } catch {
    return {
      error: "Verification is temporarily unavailable. Please try later.",
    };
  }
  if (!result?.challenge)
    return {
      error:
        "Student verification is awaiting secure enrollment and email configuration.",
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
  try {
    const result = await broker({ op: "verify", challenge, code });
    if (!result?.session) return { error: FAILURE };
    const db = await createClient();
    const { error } = await db.auth.setSession(result.session);
    if (error) return { error: FAILURE };
    (await cookies()).delete(cookieName);
  } catch {
    return { error: FAILURE };
  }
  revalidatePath("/", "layout");
  redirect("/");
}
export async function studentLogout(form: FormData) {
  const db = await createClient();
  const all = form.get("all") === "true";
  const { error } = await db.rpc("revoke_student_sessions", { p_all: all });
  if (error) throw new Error("Unable to revoke access. Retry signing out.");
  const { error: signoutError } = await db.auth.signOut({
    scope: all ? "global" : "local",
  });
  if (signoutError) throw new Error("Unable to sign out. Please retry.");
  (await cookies()).delete(cookieName);
  revalidatePath("/", "layout");
  redirect("/verify");
}
