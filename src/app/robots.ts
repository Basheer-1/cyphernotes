import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/staff", "/api", "/auth", "/login", "/verify", "/recover", "/notifications", "/profile", "/forum/new"],
    },
    sitemap: "https://smiunotes.com/sitemap.xml",
    host: "https://smiunotes.com",
  };
}

