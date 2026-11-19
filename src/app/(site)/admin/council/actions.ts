"use server";
import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

export type ProvisionState = { error?: string; login_id?: string; password?: string };
export async function provisionCouncilAdmin(_previous: ProvisionState, form: FormData): Promise<ProvisionState> {
  await requireAdmin();
  const loginId = form.get("login_id");
  if (loginId !== "COUNCIL-ADMIN-01" && loginId !== "COUNCIL-ADMIN-02")
    return { error: "Invalid Council account." };
  const db = await createClient();
  const { data: session, error } = await db.auth.getSession();
  const config = getSupabaseConfig();
  if (error || !session.session?.access_token || !config)
    return { error: "Please sign in again to create this account." };
  try {
    const response = await fetch(config.url + "/functions/v1/council-admin-provision", {
      method: "POST",
      headers: {
        apikey: config.key,
        Authorization: "Bearer " + session.session.access_token,
        "content-type": "application/json",
      },
      cache: "no-store",
      body: JSON.stringify({ login_id: loginId }),
      signal: AbortSignal.timeout(15000),
    });
    const result = await response.json();
    if (!response.ok || typeof result?.password !== "string")
      return { error: "Council account unavailable or already provisioned. No existing account was modified." };
    return { login_id: loginId, password: result.password };
  } catch {
    return { error: "Provisioning temporarily unavailable." };
  }
}
