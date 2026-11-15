import { Suspense, type ReactNode } from "react";
import { PageMotion } from "@/components/ui/page-motion";
import { Navbar } from "@/components/layout/navbar";
import { FirstVisitDisclaimer } from "@/components/layout/first-visit-disclaimer";
import { SupportBanner } from "@/components/layout/support-banner";
import { Footer } from "@/components/layout/footer";
import { getReader } from "@/lib/students/access";
import { getStudentProfile } from "@/lib/students/profile";
import { getSupabaseConfig } from "@/lib/supabase/config";

async function SessionLayout({ children }: { children: ReactNode }) {
  const reader = getSupabaseConfig() ? await getReader() : null;
  const profile = reader ? await getStudentProfile(reader.db) : undefined;
  const notifications = reader ? await reader.db.rpc("my_member_notifications") : null;
  const updateEditorAccess = reader ? await reader.db.from("updates_editors").select("user_id").eq("user_id", reader.user.id).maybeSingle() : null;
  const updateVerification = updateEditorAccess?.data && profile?.role !== "admin"\n    ? await reader!.db.rpc("student_verification_status") : null;\n  const updatesEditor = Boolean(updateEditorAccess?.data) &&\n    (profile?.role === "admin" || (!updateVerification?.error && updateVerification?.data?.status === "verified"));
  const unreadNotifications = !notifications?.error ? Number(notifications?.data?.unread ?? 0) : 0;
  return (
    <div className="site-background flex min-h-dvh flex-col">
      <FirstVisitDisclaimer />
      <SupportBanner />
      <Navbar profile={profile} updatesEditor={updatesEditor} unreadNotifications={unreadNotifications} loginEnabled={process.env.STUDENT_OTP_ENABLED === "true" && Boolean(process.env.STUDENT_BROKER_KEY)} />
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
      fallback={<p role="status" className="p-8 text-center text-muted">Loading SMIU Notes…</p>}
    >
      <SessionLayout>{children}</SessionLayout>
    </Suspense>
  );
}
