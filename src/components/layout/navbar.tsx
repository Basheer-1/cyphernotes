"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { siteConfig } from "@/config/site";
import { StudentProfile } from "./student-profile";
import type { StudentProfile as Profile } from "@/lib/students/profile";
import { ThemeLab } from "@/components/ui/theme-lab";
import { ViewStyleLab } from "@/components/ui/view-style-lab";
import { AuthDialog } from "@/components/auth/auth-dialog";

const browseLinks = siteConfig.browseLinks;

export function Navbar({ profile, loginEnabled = false, unreadNotifications = 0 }: { profile?: Profile; loginEnabled?: boolean; unreadNotifications?: number }) {
  const pathname = usePathname();
  return <NavbarContent pathname={pathname} profile={profile} loginEnabled={loginEnabled} unreadNotifications={unreadNotifications} />;
}

/** Preserve the same navigation layout while dynamic URL data streams in. */
export function NavbarFallback() {
  return <NavbarContent pathname="" loginEnabled={false} />;
}

function NavbarContent({
  pathname,
  profile,
  loginEnabled,
  unreadNotifications = 0,
}: {
  pathname: string;
  profile?: Profile;
  loginEnabled: boolean;
  unreadNotifications?: number;
}) {
  const [browseOpen, setBrowseOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const browseButtonRef = useRef<HTMLButtonElement>(null);
  const mobileButtonRef = useRef<HTMLButtonElement>(null);
  const mobilePanelRef = useRef<HTMLDivElement>(null);

  const browseActive =
    pathname.startsWith("/browse") ||
    pathname.startsWith("/semester") ||
    pathname.startsWith("/department") ||
    pathname.startsWith("/subject");

  const navLinkClass = (active: boolean) =>
    `flex min-h-11 items-center rounded-lg px-2 lg:px-3
     text-sm font-medium transition-colors
     hover:text-accent ${active ? "text-accent" : "text-foreground"}`;

  /*
   * Close the desktop dropdown when clicking outside.
   * Close both panels when Escape is pressed.
   */
  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;

      if (!dropdownRef.current?.contains(target)) {
        setBrowseOpen(false);
      }

      if (
        !mobilePanelRef.current?.contains(target) &&
        !mobileButtonRef.current?.contains(target)
      ) {
        setMobileOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;

      if (browseOpen) {
        setBrowseOpen(false);
        browseButtonRef.current?.focus();
      }

      if (mobileOpen) {
        setMobileOpen(false);
        mobileButtonRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);

      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [browseOpen, mobileOpen]);

  return (
    <header className="glass-navbar sticky top-0 z-50">
      <nav
        aria-label="Main navigation"
        className="
          mx-auto flex h-18 max-w-7xl
          items-center justify-between px-4 sm:px-6
        "
      >
        {/* Brand wordmark */}
        <Link
          href="/"
          className="
            flex min-h-11 items-center
            font-heading text-xl font-bold tracking-tight
          "
        >
          SMIU <span className="text-accent">Notes</span>
        </Link>

        {/* Desktop navigation */}
        <div className="hidden items-center gap-1 md:flex lg:gap-4">
          <Link
            href="/"
            aria-current={pathname === "/" ? "page" : undefined}
            className={navLinkClass(pathname === "/")}
          >
            Home
          </Link>

          <div
            ref={dropdownRef}
            className="relative"
            onMouseEnter={() => setBrowseOpen(true)}
            onMouseLeave={() => setBrowseOpen(false)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                setBrowseOpen(false);
              }
            }}
          >
            <button
              ref={browseButtonRef}
              type="button"
              aria-expanded={browseOpen}
              aria-controls="desktop-browse-links"
              onClick={() => setBrowseOpen(true)}
              onFocus={() => setBrowseOpen(true)}
              className={`${navLinkClass(browseActive)} gap-2`}
            >
              Browse
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={`h-4 w-4 shrink-0 transition-transform duration-200 motion-reduce:transition-none ${browseOpen ? "rotate-180" : ""}`}
              >
                <path d="m5 7.5 5 5 5-5" />
              </svg>
            </button>

            {browseOpen && (
              <div
                id="desktop-browse-links"
                className="absolute left-0 top-full w-52 pt-2"
              >
                <div className="rounded-xl border border-line bg-surface-solid p-2 shadow-xl">
                  {browseLinks.map((link) => (
                    <Link
                      key={link.href}
                      href={link.href}
                      onClick={() => setBrowseOpen(false)}
                      className="
                        flex min-h-11 items-center rounded-lg
                        px-3 text-sm text-foreground
                        hover:bg-surface hover:text-accent
                      "
                    >
                      {link.label}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          {siteConfig.navigation
            .filter((link) => link.href !== "/")
            .map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={pathname === link.href ? "page" : undefined}
                className={navLinkClass(pathname === link.href)}
              >
                {link.label}
              </Link>
            ))}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {profile && <Link href="/notifications" aria-label={`Notifications${unreadNotifications ? ` (${unreadNotifications} unread)` : ""}`} title="Notifications" className="relative inline-flex h-11 min-w-11 items-center justify-center rounded-xl border border-line text-foreground hover:text-accent">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Z"/><path d="M10 21h4"/></svg>
            {unreadNotifications > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-accent-fill px-1.5 py-0.5 text-xs font-bold text-white">{Math.min(unreadNotifications,99)}</span>}
          </Link>}
          {profile ? <StudentProfile profile={profile} /> : <>
            <AuthDialog label="Sign in" enabled={loginEnabled} className="min-h-11 rounded-xl border border-accent/40 px-3 text-sm font-semibold text-accent" />
          </>}

          {/* Mobile navigation toggle */}
          <button
            ref={mobileButtonRef}
            type="button"
            aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
            aria-controls="mobile-navigation"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(!mobileOpen)}
            className="
              flex h-11 w-11 items-center justify-center
              rounded-xl border border-line
              text-foreground md:hidden
            "
          >
            <span aria-hidden="true" className="text-2xl">
              {mobileOpen ? "×" : "☰"}
            </span>
          </button>
        </div>
      </nav>
      {/* Staging-only design tools sit in their own toolbar to avoid
          squeezing the mobile header and authenticated navigation. */}
      <div className="staging-tools border-b border-line bg-surface-solid">
        <div className="mx-auto flex min-h-14 max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
          <span className="text-xs font-medium tracking-wide text-muted">PREVIEW · Design testing</span>
          <div className="flex items-center gap-2">
            <ThemeLab />
            <ViewStyleLab />
          </div>
        </div>
      </div>

      {/* Mobile navigation overlays the document rather than changing layout height. */}
      {mobileOpen && (
        <div
          id="mobile-navigation"
          ref={mobilePanelRef}
          className="
            absolute inset-x-0 top-full z-50 max-h-[calc(100dvh-4.5rem)] overflow-y-auto overscroll-contain
            border-b border-line bg-surface-solid px-4 py-3 shadow-2xl md:hidden
          "
        >
          <div className="mx-auto flex max-w-7xl flex-col">
            <Link
              href="/"
              onClick={() => setMobileOpen(false)}
              className={navLinkClass(pathname === "/")}
            >
              Home
            </Link>

            <p className="px-3 pt-4 pb-2 text-xs font-semibold uppercase tracking-wider text-muted">
              Browse
            </p>

            {browseLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="
                  flex min-h-11 items-center rounded-lg
                  px-6 text-sm text-foreground
                  hover:text-accent
                "
              >
                {link.label}
              </Link>
            ))}

            {siteConfig.navigation
              .filter((link) => link.href !== "/")
              .map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className={navLinkClass(pathname === link.href)}
                >
                  {link.label}
                </Link>
              ))}
          </div>
        </div>
      )}
    </header>
  );
}
