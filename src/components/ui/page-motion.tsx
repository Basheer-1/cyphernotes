"use client";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
export function PageMotion({ children }: { children: ReactNode }) {
  const path = usePathname();
  useEffect(() => {
    if (navigator.hardwareConcurrency <= 2)
      document.documentElement.dataset.lowMotion = "true";
  }, []);
  return (
    <div key={path} className="page-enter">
      {children}
    </div>
  );
}
