import { Suspense } from "react";
import Link from "next/link";
import { AccessBackdrop } from "@/components/layout/access-backdrop";
import { CouncilAdminLoginForm } from "./form";
export const metadata = { title: "Council administrator sign in", robots: {index:false,follow:false} };
export default function CouncilLoginPage() {
  return <AccessBackdrop><main className="mx-auto w-full max-w-md">
    <section className="glass-panel space-y-5 p-7 sm:p-9">
      <p className="font-semibold text-accent">SMIUNotes</p>
      <h1 className="font-heading text-2xl font-bold">Council Administrator</h1>
      <p className="text-sm text-muted">Use the Admin ID and password provided by the SMIUNotes project administrator.</p>
      <Suspense fallback={<p>Loading sign in…</p>}><CouncilAdminLoginForm /></Suspense>
      <Link href="/verify" className="inline-flex min-h-11 items-center text-sm text-accent underline">Student sign in</Link>
    </section>
  </main></AccessBackdrop>;
}
