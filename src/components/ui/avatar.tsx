"use client";
import { useState } from "react";
export function Avatar({
  name,
  id,
  version,
  size = 44,
}: {
  name: string;
  id?: string;
  version?: string | null;
  size?: number;
}) {
  const src = id && version ? `/api/avatars/${id}?v=${version}` : null;
  const [failed, setFailed] = useState<string | null>(null);
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((n) => Array.from(n)[0] ?? "")
      .join("")
      .toUpperCase() || "C";
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-accent/20 bg-accent/10 font-semibold text-accent"
      style={{ width: size, height: size }}
    >
      {src &&
      failed !==
        src /* Small, pre-resized private image; no public optimizer cache. */ ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
          onError={() => setFailed(src)}
        />
      ) : (
        <span aria-hidden="true">{initials}</span>
      )}
    </span>
  );
}
