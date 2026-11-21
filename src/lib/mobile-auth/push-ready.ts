import { mobileAuthReady } from "./ready";

/** Android FCM enrolment requires separately verified, default-off controls. */
export function mobilePushReady(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return mobileAuthReady(env) &&
    env.MOBILE_PUSH_ENABLED === "true" &&
    env.MOBILE_PUSH_DEVICE_GRANTS_VERIFIED === "true";
}
