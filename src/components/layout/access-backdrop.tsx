import type { ReactNode } from "react";

/** No site artwork or chrome is mounted in this standalone access layout. */
export function AccessBackdrop({ children }: { children: ReactNode }) {
  return (
    <div className="access-shell relative isolate flex min-h-dvh items-center justify-center px-4 py-8 sm:py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-background"
      >
        <div className="absolute -left-20 top-[10%] h-96 w-96 rounded-full bg-indigo-400/15 blur-3xl" />
        <div className="absolute -right-20 bottom-[10%] h-96 w-96 rounded-full bg-purple-400/15 blur-3xl" />
      </div>
      <div className="w-full">{children}</div>
    </div>
  );
}
