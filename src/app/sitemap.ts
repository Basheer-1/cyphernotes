import type { MetadataRoute } from "next";

const baseUrl = "https://smiunotes.com";

// Include stable public pages. Dynamic notes and catalogue entries are intentionally
// excluded until their published URLs can be enumerated safely.
export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    "/",
    "/browse",
    "/browse/semester",
    "/browse/department",
    "/browse/subject",
    "/browse/lecturer",
    "/contributors",
    "/forum",
    "/support",
    "/about",
    "/contact",
    "/disclaimer",
    "/privacy",
  ];
  return paths.map((path) => ({
    url: new URL(path, baseUrl).toString(),
    changeFrequency: path === "/" ? "weekly" : "monthly",
    priority: path === "/" ? 1 : 0.6,
  }));
}
