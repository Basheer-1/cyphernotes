import { Suspense, type ReactNode } from "react";
import { requireReader } from "@/lib/students/access";
async function Authorized({ children }: { children: ReactNode }) {
  await requireReader();
  return children;
}
export default function EducationLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <p role="status" className="mx-auto max-w-xl p-8">
          Checking your access…
        </p>
      }
    >
      <Authorized>{children}</Authorized>
    </Suspense>
  );
}
