"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { siteConfig } from "@/config/site";
import { StudentProfile } from "./student-profile";
import type { StudentProfile as Profile } from "@/lib/students/profile";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { AuthDialog } from "@/components/auth/auth-dialog";

const browseLinks = siteConfig.browseLinks;

export function Navbar({ profile, loginEnabled = false, unreadNotifications = 0, updatesEditor = false }: { profile?: Profile; loginEnabled?: boolean; unreadNotifications?: number; updatesEditor?: boolean }) {
  const pathname = usePathname();
  return <NavbarContent pathname={pathname} profile={profile} loginEnabled={loginEnabled} unreadNotifications={unreadNotifications} updatesEditor={updatesEditor} />;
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
  updatesEditor = false,
}: {
  pathname: string;
  profile?: Profile;
  loginEnabled: boolean;
  unreadNotifications?: number;
  updatesEditor?: boolean;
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
    `flex min-h-11 items-center rounded-full px-3
     text-sm font-medium transition-colors
     hover:bg-accent/10 hover:text-accent ${active ? "bg-accent/12 text-accent" : "text-foreground"}`;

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
    <header className="glass-navbar sticky top-3 z-50 mx-auto mt-3 w-[calc(100%-1.5rem)] max-w-[80rem] sm:w-[calc(100%-2.5rem)]">
      <nav
        aria-label="Main navigation"
        className="
          relative mx-auto flex min-h-16 w-full
          items-center justify-between gap-3 px-3 sm:px-5 xl:grid xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]
        "
      >
        {/* Brand wordmark */}
        <Link
          href="/"
          className="
            flex min-h-11 shrink-0 items-center whitespace-nowrap
            font-heading text-lg font-bold tracking-tight sm:text-xl
          "
        >
          SMIU <span className="text-accent">Notes</span>
        </Link>

        {/* Desktop navigation */}
        <div className="hidden items-center justify-center gap-0.5 xl:flex">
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
                <div className="glass-popover rounded-xl p-2 shadow-xl">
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
        <div className="flex shrink-0 items-center justify-end gap-2">
          {profile && <Link href="/notifications" aria-label={`Notifications${unreadNotifications ? ` (${unreadNotifications} unread)` : ""}`} title="Notifications" className="relative inline-flex h-11 min-w-11 items-center justify-center rounded-full border border-line bg-accent/5 text-foreground hover:bg-accent/10 hover:text-accent">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Z"/><path d="M10 21h4"/></svg>
            {unreadNotifications > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-accent-fill px-1.5 py-0.5 text-xs font-bold text-white">{Math.min(unreadNotifications,99)}</span>}
          </Link>}
          {profile ? <StudentProfile profile={profile} updatesEditor={updatesEditor} /> : <>
            <ThemeToggle />
            <AuthDialog label="Sign in" enabled={loginEnabled} className="min-h-11 rounded-full border border-accent/35 bg-accent/10 px-4 text-sm font-semibold text-accent hover:bg-accent/15" />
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
              rounded-full border border-line bg-accent/5
              text-foreground xl:hidden
            "
          >
            <span aria-hidden="true" className="text-2xl">
              {mobileOpen ? "×" : "☰"}
            </span>
          </button>
        </div>
      </nav>

      {/* Mobile navigation overlays the document rather than changing layout height. */}
      {mobileOpen && (
        <div
          id="mobile-navigation"
          ref={mobilePanelRef}
          className="
            absolute left-0 right-0 top-[calc(100%+0.65rem)] z-50 max-h-[calc(100dvh-6rem)] overflow-y-auto overscroll-contain
            glass-mobile-menu rounded-[1.5rem] border border-line px-4 py-3 shadow-2xl xl:hidden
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
