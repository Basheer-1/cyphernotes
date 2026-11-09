import { createClient } from "@supabase/supabase-js";
import { createStudentHandler } from "./handler.ts";
const url = Deno.env.get("SUPABASE_URL")!;
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
Deno.serve(
  createStudentHandler({
    brokerKey: Deno.env.get("STUDENT_BROKER_KEY") ?? "",
    enabled:
      Deno.env.get("STUDENT_OTP_ENABLED") === "true" &&
      Deno.env.get("STUDENT_EMAIL_ASSOCIATIONS_APPROVED") === "true",
    client: () =>
      createClient(url, key, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      }),
    waitUntil: (promise) => EdgeRuntime.waitUntil(promise),
    onDeliveryFailure: (status) =>
      console.warn(
        JSON.stringify({ event: "student_email_delivery_failed", status }),
      ),
  }),
);
