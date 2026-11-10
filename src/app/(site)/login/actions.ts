"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type LoginState = { error: string | null };
/** Legacy actions also fail closed for cached password forms. */
export async function login(
  _previous: LoginState,
  _form: FormData,
): Promise<LoginState> {
  void _previous;
  void _form;
  return {
    error:
      "Staff email/password sign-in has been retired. Continue with your Student ID.",
  };
}

export async function logout() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) throw new Error("Unable to sign out. Please try again.");
  revalidatePath("/", "layout");
  redirect("/login");
}
