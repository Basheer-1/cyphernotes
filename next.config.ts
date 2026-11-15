import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    const origin = new URL(
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
        "https://qwfofzydcypusgylukdr.supabase.co",
    ).origin;
    const r2Origin = process.env.NOTE_MEDIA_R2_ORIGIN;
    if (r2Origin && !/^https:\/\/[a-f0-9]{32}\.r2\.cloudflarestorage\.com$/.test(r2Origin)) {
      throw new Error("NOTE_MEDIA_R2_ORIGIN must be the exact account's HTTPS R2 S3 origin.");
    }
    const dev = process.env.NODE_ENV !== "production";
    const csp = [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com${dev ? " 'unsafe-eval'" : ""}`,
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self'",
      `img-src 'self' data: blob: ${origin}`,
      `connect-src 'self' ${origin}${r2Origin ? ` ${r2Origin}` : ""} https://challenges.cloudflare.com${dev ? " ws: wss:" : ""}`,
      "frame-src https://challenges.cloudflare.com",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "worker-src 'self' blob:",
    ].join("; ");
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
          ...(!dev
            ? [
                {
                  key: "Strict-Transport-Security",
                  value: "max-age=31536000; includeSubDomains",
                },
              ]
            : []),
        ],
      },
    ];
  },
  cacheComponents: true,
  // Avoid corrupted persisted Turbopack databases when switching dev/build workspaces.
  experimental: {
    serverActions: { bodySizeLimit: "3mb" },
    turbopackFileSystemCacheForDev: false,
    turbopackFileSystemCacheForBuild: false,
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

