import { AwsClient } from "aws4fetch";
import type { SupabaseClient } from "@supabase/supabase-js";

export type MediaBucket = "notes" | "note-pages";
export type ObjectInfo = { size: number; contentType: string };
export type UploadTicket =
  | { provider: "supabase"; path: string; token: string }
  | { provider: "r2"; url: string; headers: Record<string, string> };
export interface MediaStorage {
  provider: "supabase" | "r2";
  info(bucket: MediaBucket, path: string): Promise<ObjectInfo | null>;
  read(bucket: MediaBucket, path: string, max: number, range?: string): Promise<Uint8Array>;
  signedRead(bucket: MediaBucket, path: string, ttl: number): Promise<string>;
  ticket(bucket: MediaBucket, path: string, bytes: number): Promise<UploadTicket>;
  remove(bucket: MediaBucket, paths: string[]): Promise<void>;
}
const uuid = "[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
export function validateObject(bucket: MediaBucket, path: string) {
  const pattern = bucket === "notes" ? `^${uuid}/document\\.pdf$` : `^${uuid}/${uuid}/(?:[1-9]|[1-5][0-9]|60)\\.webp$`;
  if (!["notes", "note-pages"].includes(bucket) || !new RegExp(pattern, "i").test(path)) throw Error("Invalid media object");
}
const mime = (bucket: MediaBucket) => bucket === "notes" ? "application/pdf" : "image/webp";
export async function boundedBytes(response: Response, max: number) {
  if (!response.ok || !response.body || Number(response.headers.get("content-length") ?? 0) > max) {
    await response.body?.cancel();
    throw Error("Media object unavailable or oversized");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > max) { await reader.cancel(); throw Error("Media object oversized"); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}

export function supabaseMedia(db: SupabaseClient): MediaStorage {
  return {
    provider: "supabase",
    async info(bucket, path) {
      validateObject(bucket, path);
      const { data, error } = await db.storage.from(bucket).info(path);
      if (error) {
        if (Number(error.status) === 404 || /not found|does not exist/i.test(error.message)) return null;
        throw Error("Storage metadata unavailable");
      }
      if (!Number.isFinite(data.size) || !data.contentType) throw Error("Storage metadata incomplete");
      return { size: data.size!, contentType: data.contentType };
    },
    async read(bucket, path, max) {
      validateObject(bucket, path);
      const { data, error } = await db.storage.from(bucket).download(path);
      if (error || !data || data.size > max) throw Error("Storage download unavailable");
      return new Uint8Array(await data.arrayBuffer());
    },
    async signedRead(bucket, path, ttl) {
      validateObject(bucket, path);
      const { data, error } = await db.storage.from(bucket).createSignedUrl(path, ttl);
      if (error || !data) throw Error("Unable to sign media");
      return data.signedUrl;
    },
    async ticket(bucket, path) {
      validateObject(bucket, path);
      const { data, error } = await db.storage.from(bucket).createSignedUploadUrl(path, { upsert: false });
      if (error || !data) throw Error("Unable to prepare private upload");
      return { provider: "supabase", path: data.path, token: data.token };
    },
    async remove(bucket, paths) {
      paths.forEach(path => validateObject(bucket, path));
      if (!paths.length) return;
      const { error } = await db.storage.from(bucket).remove(paths);
      if (error) throw Error("Unable to remove media");
    },
  };
}

export type R2Config = { accountId: string; bucket: string; accessKeyId: string; secretAccessKey: string };
export function readR2Config(env: (key: string) => string | undefined): R2Config | null {
  const values = ["R2_ACCOUNT_ID", "R2_MEDIA_BUCKET", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"].map(env);
  if (values.every(value => !value)) return null;
  const [accountId, bucket, accessKeyId, secretAccessKey] = values;
  if (!accountId || !/^[a-f0-9]{32}$/.test(accountId) || !bucket || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket) || !accessKeyId || !secretAccessKey) throw Error("R2 configuration incomplete");
  return { accountId, bucket, accessKeyId, secretAccessKey };
}
export class R2Media implements MediaStorage {
  readonly provider = "r2" as const;
  private client: AwsClient;
  constructor(private config: R2Config, private fetcher: typeof fetch = fetch) {
    this.client = new AwsClient({ ...config, service: "s3", region: "auto", retries: 0 });
  }
  private url(bucket: MediaBucket, path: string) {
    validateObject(bucket, path);
    return `https://${this.config.accountId}.r2.cloudflarestorage.com/${this.config.bucket}/${bucket}/${path}`;
  }
  private async request(bucket: MediaBucket, path: string, init: RequestInit) {
    const request = await this.client.sign(this.url(bucket, path), init);
    return this.fetcher(request, { signal: AbortSignal.timeout(30000) });
  }
  async info(bucket: MediaBucket, path: string) {
    const response = await this.request(bucket, path, { method: "HEAD" });
    if (response.status === 404) return null;
    if (!response.ok) throw Error("R2 metadata unavailable");
    return { size: Number(response.headers.get("content-length")), contentType: response.headers.get("content-type") ?? "" };
  }
  async read(bucket: MediaBucket, path: string, max: number, range?: string) {
    const response = await this.request(bucket, path, { method: "GET", headers: range ? { Range: range } : undefined });
    return boundedBytes(response, max);
  }
  async signedRead(bucket: MediaBucket, path: string, ttl: number) {
    if (!Number.isInteger(ttl) || ttl < 1 || ttl > 60) throw Error("Invalid private-link lifetime");
    const url = new URL(this.url(bucket, path));
    url.searchParams.set("X-Amz-Expires", String(ttl));
    return (await this.client.sign(url, { aws: { signQuery: true } })).url;
  }
  async ticket(bucket: MediaBucket, path: string, bytes: number): Promise<UploadTicket> {
    const max = bucket === "notes" ? 20971520 : 1048576;
    if (!Number.isInteger(bytes) || bytes < 1 || bytes > max) throw Error("Invalid upload size");
    const url = new URL(this.url(bucket, path));
    url.searchParams.set("X-Amz-Expires", "60");
    const headers = { "Content-Type": mime(bucket), "If-None-Match": "*" };
    // Browser fetch adds Content-Length for the Blob. Signing it binds the
    // capability to this exact size; If-None-Match prevents replay/overwrite.
    const signed = await this.client.sign(url, {
      method: "PUT", headers: { ...headers, "Content-Length": String(bytes) },
      aws: { signQuery: true, allHeaders: true },
    });
    return { provider: "r2", url: signed.url, headers };
  }
  async putIfAbsent(bucket: MediaBucket, path: string, bytes: Uint8Array) {
    const response = await this.request(bucket, path, {
      method: "PUT", headers: { "Content-Type": mime(bucket), "If-None-Match": "*" }, body: bytes as BodyInit,
    });
    if (!response.ok && response.status !== 412) throw Error("R2 copy failed");
  }
  async remove(bucket: MediaBucket, paths: string[]) {
    for (const path of paths) {
      const response = await this.request(bucket, path, { method: "DELETE" });
      if (!response.ok && response.status !== 404) throw Error("R2 removal failed");
    }
  }
}

export function mediaStores(db: SupabaseClient, env: (key: string) => string | undefined) {
  const source = supabaseMedia(db);
  const provider = env("NOTE_STORAGE_PROVIDER") || "supabase";
  if (!["supabase", "r2"].includes(provider)) throw Error("Unknown media provider");
  let config: R2Config | null = null;
  try { config = readR2Config(env); }
  catch (error) { if (provider === "r2") throw error; }
  const r2 = config ? new R2Media(config) : null;
  if (provider === "r2" && !r2) throw Error("Media provider is not configured");
  return { source, r2, active: provider === "r2" ? r2! : source };
}
