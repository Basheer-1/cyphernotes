import { Suspense, type ReactNode } from "react";
import { PageMotion } from "@/components/ui/page-motion";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { AccessBackdrop } from "@/components/layout/access-backdrop";
import { getReader } from "@/lib/students/access";
import { getStudentProfile } from "@/lib/students/profile";
import { getSupabaseConfig } from "@/lib/supabase/config";

async function SessionLayout({ children }: { children: ReactNode }) {
  const reader = getSupabaseConfig() ? await getReader() : null;
  if (!reader) return <AccessBackdrop>{children}</AccessBackdrop>;
  const profile = await getStudentProfile(reader.db);
  return (
    <div className="site-background flex min-h-dvh flex-col">
      <Navbar profile={profile} />
      <div className="flex-1">
        <PageMotion>{children}</PageMotion>
      </div>
      <Footer />
    </div>
  );
}
/** Public support remains accessible; private user data stays behind request-time Suspense. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <AccessBackdrop>
          <p role="status" className="mx-auto max-w-md text-center text-muted">
            Loading CypherNotes…
          </p>
        </AccessBackdrop>
      }
    >
      <SessionLayout>{children}</SessionLayout>
    </Suspense>
  );
}
