import type { Metadata } from "next";
import { type ReactNode } from "react";
import { Inter, Space_Grotesk } from "next/font/google";
import Script from "next/script";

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
  appleWebApp: { capable: true, title: "SMIUNotes", statusBarStyle: "default" },
  openGraph: {
    type: "website",
    siteName: siteConfig.name,
    title: siteConfig.name,
    description: siteConfig.description,
    url: "https://smiunotes.com",
    images: [{
      url: "/opengraph-image",
      width: 1200,
      height: 630,
      alt: "SMIU Notes — Free student study notes for SMIU",
    }],
  },
  twitter: {
    card: "summary_large_image",
    title: siteConfig.name,
    description: siteConfig.description,
    images: ["/opengraph-image"],
  },
};


const siteStructuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": "https://smiunotes.com/#website",
      name: "SMIUNotes",
      url: "https://smiunotes.com",
      description: "Independent student-contributed study notes and updates for SMIU students.",
      inLanguage: "en",
    },
    {
      "@type": "Organization",
      "@id": "https://smiunotes.com/#organization",
      name: "SMIUNotes",
      url: "https://smiunotes.com",
      description: "An independent, student-run SMIU study resource; not an official university website.",
    },
  ],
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
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(siteStructuredData).replace(/</g, "\\u003c") }} />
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

          <Script src="/_vercel/insights/script.js" strategy="afterInteractive" />

          <div id="main-content" className="flex-1">
            {children}
          </div>
        </div>
      </body>
    </html>
  );
}
