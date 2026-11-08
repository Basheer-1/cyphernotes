import Link from "next/link";
import { siteConfig } from "@/config/site";

/**
 * Shared public website footer.
 *
 * Public links are kept in siteConfig to make
 * future navigation changes straightforward.
 */
export function Footer() {
  return (
    <footer className="border-t border-line bg-background">
      <div
        className="
          mx-auto flex max-w-7xl flex-col gap-6
          px-4 py-8 sm:px-6
          md:flex-row md:items-center md:justify-between
        "
      >
        {/* Identity and disclaimer */}
        <div className="space-y-2">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center font-heading text-lg font-bold"
          >
            Cypher<span className="text-accent">Notes</span>
          </Link>

          <p className="max-w-sm text-sm leading-relaxed text-muted">
            Free educational notes for SMIU students. An independent student
            project, not officially affiliated with SMIU.
          </p>
        </div>

        {/* Footer links */}
        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap gap-x-5 gap-y-1"
        >
          {siteConfig.footerLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="
                inline-flex min-h-11 items-center text-sm
                text-muted transition-colors hover:text-accent
              "
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="border-t border-line px-4 py-4 text-center text-xs text-muted">
        © 2026 CypherNotes. All rights reserved.
      </div>
    </footer>
  );
}
