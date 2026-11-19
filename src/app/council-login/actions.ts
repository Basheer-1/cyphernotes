"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { keyedLookup } from "../../../supabase/functions/student-auth/policy";

export type AdminLoginState = { error?: string };
export async function councilAdminLogin(_previous: AdminLoginState, form: FormData): Promise<AdminLoginState> {
  const loginId = String(form.get("admin_id") ?? "").trim().toUpperCase();
  const password = form.get("password");
  if (!/^COUNCIL-ADMIN-0[12]$/.test(loginId) ||
      typeof password !== "string" || !password || password.length > 1024)
    return { error: "Invalid Admin ID or password." };
  const brokerKey = process.env.STUDENT_BROKER_KEY;
  if (!brokerKey || brokerKey.length < 32) return { error: "Admin sign-in temporarily unavailable." };
  const db = await createClient();
  try {
    const { data: record, error: lookupError } = await db.rpc("resolve_council_admin_login", {
      p_login_id: loginId,
      p_lookup_key: await keyedLookup(loginId, brokerKey),
    });
    if (lookupError) return { error: "Admin sign-in temporarily unavailable." };
    if (!record?.email || !record?.user_id) return { error: "Invalid Admin ID or password." };
    const { data: session, error } = await db.auth.signInWithPassword({
      email: record.email, password,
    });
    if (error || !session.user || session.user.id !== record.user_id) {
      const four = error?.message?.toLowerCase().includes("four devices");
      return { error: four
        ? "Four devices are already signed in. Remove a device from an existing session before trying again."
        : "Invalid Admin ID or password." };
    }
    const { data: membership, error: memberError } = await db.from("staff_members")
      .select("role,source").eq("user_id",session.user.id).maybeSingle();
    if (memberError || membership?.role !== "university_admin" || membership?.source !== "legacy") {
      await db.auth.signOut({ scope: "local" });
      return { error: "Admin access not authorized." };
    }
  } catch {
    return { error: "Admin sign-in temporarily unavailable." };
  }
  revalidatePath("/", "layout");
  redirect("/admin");
}
