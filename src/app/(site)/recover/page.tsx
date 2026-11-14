import Link from "next/link";
import { RecoveryForm } from "./recovery-form";
export const metadata = {
  title: "Student account recovery",
  robots: { index: false, follow: false },
};
export default function RecoveryPage() {
  return (
    <main className="view-page view-profile mx-auto w-full max-w-xl px-4 py-16">
      <section className="glass-panel space-y-6 p-6 sm:p-10">
        <h1 className="font-heading text-3xl font-bold">
          Recover your student access
        </h1>
        <p className="text-muted">
          Lost your email, or someone claimed your ID? Request a private
          administrator review.
        </p>
        <RecoveryForm />
        <div className="flex gap-5 text-accent">
          <Link href="/verify">Back to sign-in</Link>
          <Link href="/contact">Contact support</Link>
        </div>
      </section>
    </main>
  );
}
