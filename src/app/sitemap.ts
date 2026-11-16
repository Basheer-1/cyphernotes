import type { MetadataRoute } from "next";
import { getSitemapNotes, getSitemapUpdates } from "@/lib/public-seo-data";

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
    "/updates",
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
  const [notes, updates] = await Promise.all([getSitemapNotes(), getSitemapUpdates()]);
  return [...pages, ...updates.map(update => ({
    url: `${baseUrl}/updates/${update.slug}`,
    lastModified: update.updated_at,
    changeFrequency: "weekly" as const,
    priority: 0.7,
  })), ...notes.map(note => ({
    url: `${baseUrl}/notes/${note.id}`,
    lastModified: note.updated_at,
    changeFrequency: "monthly" as const,
    priority: 0.8,
  }))];
}

