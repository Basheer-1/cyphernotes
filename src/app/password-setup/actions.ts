"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type SetupState = { error?: string };

export async function completePasswordSetup(
  _state: SetupState, form: FormData,
): Promise<SetupState> {
  const password = form.get("password");
  const confirm = form.get("confirm");
  if (typeof password !== "string" || password.length < 12 || password.length > 128)
    return { error: "Use a password of 12–128 characters." };
  if (password !== confirm) return { error: "Passwords do not match." };
  const db = await createClient();
  const { data: user, error: userError } = await db.auth.getUser();
  if (userError || !user.user) return { error: "Your session expired. Sign in again." };
  const { data: required, error: checkError } = await db.rpc("student_password_setup_required");
  if (checkError) return { error: "Unable to verify your account. Please retry." };
  if (required !== true) {
    revalidatePath("/", "layout");
    redirect("/");
  }
  const { error } = await db.auth.updateUser({ password });
  if (error) return { error: "Password setup was not accepted. Try a different password." };
  const { data: stillRequired, error: verifyError } = await db.rpc("student_password_setup_required");
  if (verifyError || stillRequired !== false)
    return { error: "Password saved, but setup confirmation is pending. Please try again." };
  revalidatePath("/", "layout");
  redirect("/");
}
