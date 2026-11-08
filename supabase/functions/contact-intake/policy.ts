export async function verifyTurnstile(
  token: unknown,
  secret: string,
  hosts: string[],
  fetcher: typeof fetch = fetch,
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
    if (!response.ok) return false;
    const data = await response.json();
    return (
      data.success === true &&
      data.action === "contact" &&
      typeof data.hostname === "string" &&
      hosts.includes(data.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}
