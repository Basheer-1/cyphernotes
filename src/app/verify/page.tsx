import { AccessBackdrop } from "@/components/layout/access-backdrop";
import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { VerificationForm } from "./verification-form";
export const metadata = {
  title: "Student verification",
  robots: { index: false, follow: false },
};
async function Verification() {
  await connection();
  return (
    <VerificationForm
      hasChallenge={Boolean(
        (await cookies()).get("cn-student-challenge")?.value,
      )}
      enabled={
        process.env.STUDENT_OTP_ENABLED === "true" &&
        Boolean(process.env.STUDENT_BROKER_KEY)
      }
    />
  );
}
export default function VerifyPage() {
  return (
    <AccessBackdrop>
      <main className="mx-auto w-full max-w-lg">
        <section className="glass-panel access-card w-full space-y-6 p-6 shadow-xl shadow-indigo-500/5 sm:p-9">
          <p className="text-sm text-accent">CypherNotes · SMIU students</p>
          <h1 className="font-heading text-3xl font-bold">
            Welcome to your study space.
          </h1>
          <p className="text-muted">
            Enter your Student ID. We’ll send a code to your email.
          </p>
          <Suspense
            fallback={<p role="status">Loading secure verification…</p>}
          >
            <Verification />
          </Suspense>
          <div className="flex flex-wrap gap-5 text-sm text-accent">
            <Link href="/login">Staff sign-in</Link>
            <Link href="/recover">Account recovery</Link>
            <Link href="/privacy">Privacy</Link>
          </div>
        </section>
      </main>
    </AccessBackdrop>
  );
}
