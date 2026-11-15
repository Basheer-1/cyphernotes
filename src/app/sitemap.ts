import type { MetadataRoute } from "next";
import { getSitemapNotes } from "@/lib/public-seo-data";

const baseUrl = "https://smiunotes.com";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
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
  const pages: MetadataRoute.Sitemap = paths.map((path) => ({
    url: new URL(path, baseUrl).toString(),
    changeFrequency: path === "/" ? "weekly" : "monthly",
    priority: path === "/" ? 1 : 0.6,
  }));
  const notes = await getSitemapNotes();
  return [...pages, ...notes.map(note => ({
    url: `${baseUrl}/notes/${note.id}`,
    lastModified: note.updated_at,
    changeFrequency: "monthly" as const,
    priority: 0.8,
  }))];
}

