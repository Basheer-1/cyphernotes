"use client";

/**
 * CypherNotes Theme Toggle
 *
 * The root layout applies the saved theme before
 * hydration. CSS handles icon visibility, ensuring
 * server and client render identical markup.
 *
 * No React state or useEffect is required.
 */
export function ThemeToggle() {
  function toggleTheme() {
    const root = document.documentElement;

    const nextIsLight = !root.classList.contains("light");

    root.classList.toggle("light", nextIsLight);

    try {
      localStorage.setItem("cypher-theme", nextIsLight ? "light" : "dark");
    } catch {
      // Theme toggle still works without storage.
    }
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Toggle color theme"
      title="Toggle color theme"
      className="
        flex h-11 w-11 items-center justify-center
        rounded-xl border border-line
        bg-surface-solid text-foreground
        transition-colors hover:text-accent
      "
    >
      {/* Moon: dark theme */}
      <svg
        className="block [.light_&]:hidden"
        width="21"
        height="21"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z" />
      </svg>

      {/* Sun: light theme */}
      <svg
        className="hidden [.light_&]:block"
        width="21"
        height="21"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    </button>
  );
}
