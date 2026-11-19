"use server";
import { createClient as createAuthClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

export type PasswordState = { error?: string; success?: string };

export async function changeStudentPassword(_state: PasswordState, form: FormData): Promise<PasswordState> {
  const current = form.get("current_password");
  const next = form.get("new_password");
  const confirm = form.get("confirm_password");
  if (typeof current !== "string" || !current || current.length > 1024)
    return { error: "Enter your current password. If you forgot it, sign in using Email OTP to reset it." };
  if (typeof next !== "string" || next.length < 12 || next.length > 128)
    return { error: "New password must be 12–128 characters." };
  if (next !== confirm) return { error: "New passwords do not match." };
  if (current === next) return { error: "Choose a password different from the current one." };
  const db = await createClient();
  const { data: { user }, error: userError } = await db.auth.getUser();
  if (userError || !user?.email) return { error: "Please sign in again." };
  const config = getSupabaseConfig();
  if (!config) return { error: "Authentication temporarily unavailable." };

  // Verify existing password using an isolated Auth client. Never replace the
  // browser's current reader-granted session with this secondary Auth session.
  const verifyClient = createAuthClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  try {
    const { data: verified, error: verifyError } = await verifyClient.auth.signInWithPassword({
      email: user.email, password: current,
    });
    if (verifyError || verified.user?.id !== user.id) return { error: "Current password is incorrect." };
    // Clean up the verification-only Auth session before modifying the existing one.
    await verifyClient.auth.signOut({ scope: "local" });
    const { error: changeError } = await db.auth.updateUser({
      password: next, current_password: current,
    });
    if (changeError) return { error: "Password change was not accepted. Try again or use Email OTP." };
    return { success: "Password updated. Use the new password next time you sign in." };
  } catch {
    return { error: "Password change temporarily unavailable. Try again later." };
  }
}
