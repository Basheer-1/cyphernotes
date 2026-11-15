import type { Metadata } from "next";

export const siteUrl = "https://smiunotes.com";

/** Keep each page's canonical and share preview on the same public URL. */
export function publicPageMetadata(path: string, title: string, description: string): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: "SMIU Notes",
      url: new URL(path, siteUrl).toString(),
      title,
      description,
      images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "SMIU Notes" }],
    },
    twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
  };
}
