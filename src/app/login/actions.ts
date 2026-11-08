"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { isStaffRole, readLoginInput } from "@/lib/auth/policy";

export type LoginState = { error: string | null };
const failure = {
  error:
    "Unable to sign in. Check your credentials and staff access, then try again.",
};

export async function login(
  _previous: LoginState,
  form: FormData,
): Promise<LoginState> {
  const input = readLoginInput(form);
  if (!input) return { error: "Enter a valid email address and password." };
  if (!getSupabaseConfig())
    return { error: "Staff sign-in is not configured yet." };
  let destination: "/admin" | "/staff" = "/staff";
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword(input);
    if (error || !data.user) return failure;
    const { data: member, error: memberError } = await supabase
      .from("staff_members")
      .select("role")
      .eq("user_id", data.user.id)
      .maybeSingle();
    if (memberError || !isStaffRole(member?.role)) {
      await supabase.auth.signOut({ scope: "local" });
      return failure;
    }
    destination = member.role === "admin" ? "/admin" : "/staff";
  } catch {
    // Do not return provider messages, tokens, passwords or account existence details.
    return failure;
  }
  revalidatePath("/", "layout");
  // Outside the catch: Next.js redirects intentionally throw.
  redirect(destination);
}

export async function logout() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) throw new Error("Unable to sign out. Please try again.");
  revalidatePath("/", "layout");
  redirect("/login");
}
