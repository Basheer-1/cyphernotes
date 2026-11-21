/**
 * Central mobile-auth readiness gate. All privileged mobile routes MUST use
 * this guard. No client or preview should enable the feature with only a
 * boolean toggle; the server must have the CAPTCHA and existing broker ready.
 */
export function mobileAuthReady(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return (
    env.MOBILE_AUTH_ENABLED === "true" &&
    env.STUDENT_OTP_ENABLED === "true" &&
    // Explicitly attest staging/production device-grant RPC parity first.
    env.MOBILE_AUTH_GRANTS_VERIFIED === "true" &&
    typeof env.STUDENT_BROKER_KEY === "string" &&
    env.STUDENT_BROKER_KEY.length >= 32 &&
    typeof (env.MOBILE_AUTH_TURNSTILE_HOSTNAME === "smiunotes.com"
      ? env.MOBILE_TURNSTILE_SECRET_KEY
      : (env.MOBILE_TURNSTILE_SECRET_KEY ?? env.TURNSTILE_SECRET_KEY)) === "string" &&
    (env.MOBILE_AUTH_TURNSTILE_HOSTNAME === "smiunotes.com"
      ? env.MOBILE_TURNSTILE_SECRET_KEY
      : (env.MOBILE_TURNSTILE_SECRET_KEY ?? env.TURNSTILE_SECRET_KEY))!.length >= 16 &&
    typeof env.MOBILE_TURNSTILE_SITE_KEY === "string" &&
    /^[A-Za-z0-9_-]{10,150}$/.test(env.MOBILE_TURNSTILE_SITE_KEY) &&
    typeof env.MOBILE_AUTH_TURNSTILE_HOSTNAME === "string" &&
    env.MOBILE_AUTH_TURNSTILE_HOSTNAME.trim().length > 3
  );
}
