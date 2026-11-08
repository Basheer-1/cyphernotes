export type VerificationDiagnostic = {
  reason: string;
  httpStatus?: number;
  errorCodes?: string[];
  hostname?: string;
  action?: string;
  allowedHosts?: string[];
};
export async function verifyTurnstile(
  token: unknown,
  secret: string,
  hosts: string[],
  fetcher: typeof fetch = fetch,
  report: (diagnostic: VerificationDiagnostic) => void = () => {},
) {
  if (
    typeof token !== "string" ||
    !token ||
    token.length > 2048 ||
    !secret ||
    !hosts.length
  )
    return false;
  // Public dummy secrets are never a production verification credential.
  if (/^[123]x0{30,}AA$/.test(secret)) return false;
  try {
    const response = await fetcher(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret, response: token }),
        signal: AbortSignal.timeout(10000),
      },
    );
    const data = await response.json();
    const codes = new Set(["missing-input-secret", "invalid-input-secret", "missing-input-response", "invalid-input-response", "bad-request", "timeout-or-duplicate", "internal-error"]);
    if (!response.ok || data.success !== true) {
      report({ reason: "provider_rejected", httpStatus: response.status, errorCodes: Array.isArray(data["error-codes"])
        ? data["error-codes"].filter((code: unknown): code is string => typeof code === "string" && codes.has(code)) : [] });
      return false;
    }
    const hostname = typeof data.hostname === "string" ? data.hostname.toLowerCase() : "";
    if (data.action !== "contact" || !hosts.includes(hostname)) {
      report({ reason: data.action !== "contact" ? "action_mismatch" : "hostname_mismatch",
        hostname: /^[a-z0-9.-]{1,253}$/.test(hostname) ? hostname : "invalid",
        action: data.action === "contact" ? "contact" : "unexpected", allowedHosts: hosts });
      return false;
    }
    return true;
  } catch {
    report({ reason: "provider_unavailable" });
    return false;
  }
}
