import type { SupabaseClient } from "@supabase/supabase-js";
import { readBody } from "../_shared/body.ts";
import {
  studentId,
  candidateEmail,
  otpCode,
  keyedLookup,
  sameSecret,
  GENERIC,
  FAILURE,
} from "./policy.ts";
export type BrokerDependencies = {
  brokerKey: string;
  enabled: boolean;
  client: () => SupabaseClient;
  waitUntil: (promise: Promise<unknown>) => void;
  onDeliveryFailure?: (status: number) => void;
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
export function createStudentHandler(deps: BrokerDependencies) {
  return async (req: Request) => {
    if (req.method !== "POST")
      return reply({ error: "Method not allowed" }, 405);
    const broker = deps.brokerKey;
    if (
      broker.length < 32 ||
      !(await sameSecret(req.headers.get("x-student-broker-key") ?? "", broker))
    )
      return reply({ error: "Unauthorized" }, 401);
    // Explicit release gate: self-asserted ID ownership must be acknowledged.
    if (!deps.enabled)
      return reply(
        {
          error:
            "Student verification is awaiting secure enrollment and email configuration.",
        },
        503,
      );
    try {
      const input = JSON.parse(await readBody(req, 12288));
      const db = deps.client();
      if (input.op === "password") {
        const id = studentId(input.studentId);
        const password = typeof input.password === "string" ? input.password : "";
        if (!id || password.length < 1 || password.length > 1024)
          return reply({ error: FAILURE }, 400);
        const { data: record, error: lookupError } = await db.rpc("begin_student_password_login", {
          p_student_id: id,
          p_lookup_key: await keyedLookup(id, broker),
        });
        if (lookupError) return reply({ error: "Login temporarily unavailable." }, 503);
        if (!record?.email || !record?.user_id) return reply({ error: "Invalid Student ID or password." }, 401);
        const { data: signedIn, error: signInError } = await deps.client()
          .auth.signInWithPassword({ email: record.email, password });
        if (signInError?.message?.toLowerCase().includes("four devices"))
          return reply({ error: "DEVICE_LIMIT" }, 409);
        // GoTrue can wrap a database trigger's four-device rejection in a
        // generic HTTP 500 ("Database error granting user"), hiding the
        // original SQL error. Only after a server-side Auth failure do we
        // inspect the account's active-session count using a service-role-only
        // RPC. Never reveal this count to anonymous clients.
        if (signInError && (
          (signInError.status ?? 0) >= 500 ||
          signInError.code === "unexpected_failure" ||
          /database error|session creation|failed to close prepared/i.test(signInError.message)
        )) {
          const { data: deviceLimit, error: deviceError } = await db.rpc(
            "student_mobile_device_limit_reached",
            { p_user_id: record.user_id },
          );
          if (!deviceError && deviceLimit === true)
            return reply({ error: "DEVICE_LIMIT" }, 409);
          return reply({ error: "Login temporarily unavailable." }, 503);
        }
        if (signInError || !signedIn.session || signedIn.user?.id !== record.user_id)
          return reply({ error: "Invalid Student ID or password." }, 401);
        return reply({ session: {
          access_token: signedIn.session.access_token,
          refresh_token: signedIn.session.refresh_token,
        } });
      }
      if (input.op === "send") {
        const id = studentId(input.studentId);
        if (!id)
          return reply({ challenge: crypto.randomUUID(), message: GENERIC });
        const lookup = await keyedLookup(id, broker);
        const email = candidateEmail(input.email);
        const { data, error } = await db.rpc("begin_student_claim", {
          p_student_id: id,
          p_lookup_key: lookup,
          p_email: email,
        });
        if (error || !data)
          return reply(
            { error: "Verification is temporarily unavailable." },
            503,
          );
        // Same async path for every ID. Never return eligibility/delivery target.
        deps.waitUntil(
          (async () => {
            let { data: target } = await deps
              .client()
              .rpc("student_claim_delivery", { p_challenge: data.challenge });
            if (!target?.email) return;
            if (!target.existing_user) {
              const { error: createError } = await deps
                .client()
                .auth.admin.createUser({
                  email: target.email,
                  email_confirm: true,
                });
              // Concurrent requests may have provisioned this Auth user. Reread,
              // and recheck the pending claim, rather than resetting credentials.
              const next = await deps
                .client()
                .rpc("student_claim_delivery", { p_challenge: data.challenge });
              target = next.data;
              if (!target?.existing_user) {
                deps.onDeliveryFailure?.(createError?.status ?? 0);
                return;
              }
            }
            // Auth provisioning is NOT directory verification. Only complete RPC
            // after a successful native OTP can bind ID/email/user atomically.
            const { error: deliveryError } = await deps
              .client()
              .auth.signInWithOtp({
                email: target.email,
                options: { shouldCreateUser: false },
              });
            if (deliveryError)
              deps.onDeliveryFailure?.(deliveryError.status ?? 0);
          })().catch(() => deps.onDeliveryFailure?.(0)),
        );
        return reply({ challenge: data.challenge, message: GENERIC });
      }
      if (input.op === "recover") {
        const id = studentId(input.studentId),
          email = candidateEmail(input.email);
        const details =
          typeof input.details === "string" ? input.details.trim() : "";
        if (
          !id ||
          !email ||
          details.length < 10 ||
          details.length > 2000 ||
          /[\x00-\x1f\x7f]/.test(details)
        )
          return reply({ error: "Check your recovery request fields." }, 400);
        const { error } = await db.rpc("request_student_recovery", {
          p_student_id: id,
          p_email: email,
          p_details: details,
          p_lookup_key: await keyedLookup(id, broker),
        });
        return error
          ? reply({ error: "Recovery is temporarily unavailable." }, 503)
          : reply({
              message:
                "If eligible, the team will review your request. No account details or email association have been changed.",
            });
      }
      if (
        input.op !== "verify" ||
        !/^[0-9a-f-]{36}$/i.test(input.challenge ?? "")
      )
        return reply({ error: FAILURE }, 400);
      // Even malformed guesses consume the same durable attempt budget.
      const { data: email, error } = await db.rpc("attempt_student_challenge", {
        p_challenge: input.challenge,
      });
      const code = otpCode(input.code);
      if (error || !email || !code) return reply({ error: FAILURE }, 400);
      const { data, error: verifyError } = await deps
        .client()
        .auth.verifyOtp({ email, token: code, type: "email" });
      if (verifyError || !data.session || !data.user)
        return reply({ error: FAILURE }, 400);
      const {
        data: { user },
        error: userError,
      } = await db.auth.getUser(data.session.access_token);
      if (
        userError ||
        user?.id !== data.user.id ||
        user?.email?.toLowerCase() !== email
      )
        return reply({ error: FAILURE }, 400);
      // Only parse a token returned by verified Auth, never a caller-supplied JWT.
      const payload = JSON.parse(
        atob(
          data.session.access_token
            .split(".")[1]
            .replace(/-/g, "+")
            .replace(/_/g, "/"),
        ),
      );
      if (typeof payload.session_id !== "string")
        return reply({ error: FAILURE }, 400);
      const { data: completed, error: completeError } = await db.rpc(
        "complete_student_challenge",
        {
          p_challenge: input.challenge,
          p_user_id: user.id,
          p_session_id: payload.session_id,
        },
      );
      if (completeError || completed !== true)
        return reply({ error: FAILURE }, 400);
      // Trusted Next server only. It writes HttpOnly SSR cookies, never client props.
      return reply({
        session: {
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        },
      });
    } catch {
      return reply({ error: FAILURE }, 400);
    }
  };
}
