/** Strict request body limit for privileged native JSON endpoints.
 * Size is enforced while streaming, including requests with no Content-Length.
 */
export async function boundedJson(
  request: Request,
  maxBytes = 4096,
): Promise<Record<string, unknown> | null> {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return null;
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > 8192)
    return null;
  const header = request.headers.get("content-length");
  if (header !== null) {
    const claimed = Number(header);
    if (!Number.isSafeInteger(claimed) || claimed < 0 || claimed > maxBytes)
      return null;
  }
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const buffer = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) {
      buffer.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const decoded: unknown = JSON.parse(new TextDecoder("utf-8", {
      fatal: true,
    }).decode(buffer));
    return decoded !== null && typeof decoded === "object" &&
      !Array.isArray(decoded)
      ? decoded as Record<string, unknown>
      : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}
