"use client";
import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { useEffect, useId, useRef, useState } from "react";
import type { StudentProfile as Profile } from "@/lib/students/profile";
import { studentLogout } from "@/app/verify/actions";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export function StudentProfile({ profile, updatesEditor = false }: { profile: Profile; updatesEditor?: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null),
    button = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div
      ref={root}
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        aria-label="Open profile"
        aria-expanded={open}
        aria-controls={id}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
        className="flex h-11 w-11 items-center justify-center rounded-full border border-accent/25 bg-accent/10 font-semibold text-accent shadow-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
      >
        <Avatar
          name={profile.student_name}
          id={profile.profile_id}
          version={profile.avatar_version}
        />
      </button>
      <section
        hidden={!open}
        ref={panel}
        id={id}
        role="dialog"
        aria-labelledby={id + "-title"}
        tabIndex={-1}
        className="profile-disclosure glass-popover absolute right-[-3.25rem] top-full md:right-0 z-50 mt-3 max-h-[calc(100dvh-6rem)] w-[min(21rem,calc(100vw-2rem))] overflow-y-auto p-5 shadow-xl outline-none"
      >
        <h2 id={id + "-title"} className="font-heading font-semibold">
          Your Profile
        </h2>
        <dl className="mt-4 space-y-4 text-sm">
          <div>
            <dt className="text-muted">Name</dt>
            <dd className="mt-1 break-words font-medium">
              {profile.student_name}
            </dd>
          </div>
          {profile.student_id && (
            <div>
              <dt className="text-muted">Student ID</dt>
              <dd className="mt-1 break-all">{profile.student_id}</dd>
            </div>
          )}
          {profile.student_id && <div>
            <dt className="text-muted">Verified email</dt>
            <dd className="mt-1 break-all">{profile.verified_email}</dd>
          </div>}
          <div>
            <dt className="text-muted">Roles</dt>
            <dd className="mt-1 capitalize">{profile.role}{updatesEditor ? " · Updates Editor" : ""}</dd>
          </div>
          <div>
            <dt className="text-muted">Account status</dt>
            <dd className="mt-1 capitalize">{profile.account_status}</dd>
          </div>
        </dl>
        <div className="my-4 flex items-center justify-between border-y border-line py-3 text-sm">
          <span>Light / dark theme</span>
          <ThemeToggle />
        </div>
        <div className="mb-3 grid gap-1 text-sm">
          <Link
            href="/profile"
            onClick={() => setOpen(false)}
            className="min-h-11 rounded-xl px-4 py-3 hover:bg-accent/10"
          >
            Profile settings
          </Link>
          <Link
            href="/profile/library"
            onClick={() => setOpen(false)}
            className="min-h-11 rounded-xl px-4 py-3 hover:bg-accent/10"
          >
            My study library
          </Link>
          {profile.role === "student" && (
            <Link
              href="/profile/contribute"
              onClick={() => setOpen(false)}
              className="min-h-11 rounded-xl px-4 py-3 text-accent hover:bg-accent/10"
            >
              Become a Contributor
            </Link>
          )}
          {profile.role !== "student" && (
            <Link
              href="/staff"
              onClick={() => setOpen(false)}
              className="min-h-11 rounded-xl px-4 py-3 text-accent hover:bg-accent/10"
            >
              Contributor Dashboard
            </Link>
          )}
          {(updatesEditor || (profile.role === "admin" || profile.role === "university_admin")) && (
            <Link href="/updates/manage" onClick={() => setOpen(false)}
              className="min-h-11 rounded-xl px-4 py-3 text-accent hover:bg-accent/10">
              University Updates newsroom
            </Link>
          )}
          {(profile.role === "admin" || profile.role === "university_admin") && (
            <Link
              href="/admin"
              onClick={() => setOpen(false)}
              className="min-h-11 rounded-xl px-4 py-3 text-accent hover:bg-accent/10"
            >
              Admin Dashboard
            </Link>
          )}
        </div>
        <form action={studentLogout}>
          <button className="min-h-11 w-full rounded-xl border border-line px-4 py-2 text-left font-medium text-foreground hover:bg-accent/10 focus-visible:outline-2 focus-visible:outline-accent">
            Logout
          </button>
        </form>
        <form action={studentLogout} className="mt-2">
          <input type="hidden" name="all" value="true" />
          <button className="min-h-11 w-full px-4 py-2 text-left text-xs text-muted hover:text-accent">
            Sign out all devices
          </button>
        </form>
      </section>
    </div>
  );
}
