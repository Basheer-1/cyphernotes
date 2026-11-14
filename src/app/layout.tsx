import type { Metadata } from "next";
import { type ReactNode } from "react";
import { Inter, Space_Grotesk } from "next/font/google";

import { siteConfig } from "@/config/site";

import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://smiunotes.com"),
  title: {
    default: siteConfig.name,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  icons: {
    icon: [
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  manifest: "/site.webmanifest",
  openGraph: {
    type: "website",
    siteName: siteConfig.name,
    title: siteConfig.name,
    description: siteConfig.description,
  },
};

/*
 * Apply the saved theme before React hydration.
 *
 * This synchronous script runs during HTML parsing
 * and prevents a visible light/dark theme flash.
 *
 * Storage is guarded because some browsers block it.
 * The default theme is light.
 */
const themeScript = `
  (function () {
    try {
      var saved = localStorage.getItem("cypher-theme");
      document.documentElement.classList.toggle("light", saved !== "dark");
      var palette = localStorage.getItem("smiunotes-staging-palette");
      var allowed = ["journal", "archive", "clay", "graphite", "maroon", "mustard", "brown", "sky", "purple"];
      document.documentElement.dataset.studyTheme =
        allowed.includes(palette) ? palette : "journal";
      var view = localStorage.getItem("smiunotes-staging-view-style");
      var views = ["editorial", "dashboard", "compact", "focus"];
      document.documentElement.dataset.viewStyle =
        views.includes(view) ? view : "editorial";
    } catch (error) {
      // Keep the server-rendered light theme.
    }
  })();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="en" className="light" suppressHydrationWarning>
      <head>
        <script
          id="cypher-theme-init"
          dangerouslySetInnerHTML={{ __html: themeScript }}
        />
      </head>
      <body
        className={`
      ${inter.variable}
      ${spaceGrotesk.variable}
      antialiased
    `}
      >
        <div className="flex min-h-screen flex-col">
          <a
            href="#main-content"
            className="
          sr-only fixed left-4 top-4 z-[100]
          rounded-lg bg-surface-solid px-4 py-3
          text-foreground focus:not-sr-only
        "
          >
            Skip to content
          </a>

          <div id="main-content" className="flex-1">
            {children}
          </div>
        </div>
      </body>
    </html>
  );
}
