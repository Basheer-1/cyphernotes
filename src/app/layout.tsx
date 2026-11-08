import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { Inter, Space_Grotesk } from "next/font/google";

import { Navbar, NavbarFallback } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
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
  title: {
    default: siteConfig.name,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
};

/*
 * Apply the saved theme before React hydration.
 *
 * This synchronous script runs during HTML parsing
 * and prevents a visible light/dark theme flash.
 *
 * Storage is guarded because some browsers block it.
 * The default theme remains dark.
 */
const themeScript = `
  (function () {
    try {
      var saved = localStorage.getItem("cypher-theme");
      if (saved === "light") {
        document.documentElement.classList.add("light");
      }
    } catch (error) {
      // Keep the default dark theme.
    }
  })();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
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
        <div className="site-background flex min-h-screen flex-col">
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

          <Suspense fallback={<NavbarFallback />}>
            <Navbar />
          </Suspense>

          <div id="main-content" className="flex-1">
            {children}
          </div>

          <Footer />
        </div>
      </body>
    </html>
  );
}
