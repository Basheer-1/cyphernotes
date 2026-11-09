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
    <main className="relative isolate flex min-h-dvh w-full items-center justify-center overflow-hidden px-4 py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-background"
      >
        <div className="absolute left-1/4 top-1/4 h-72 w-72 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 h-64 w-64 rounded-full bg-purple-500/15 blur-3xl" />
      </div>
      <section className="glass-panel w-full max-w-xl space-y-6 p-6 sm:p-10">
        <p className="text-sm text-accent">CypherNotes · SMIU students</p>
        <h1 className="font-heading text-3xl font-bold">
          Welcome to your study space.
        </h1>
        <p className="text-muted">
          Enter an approved Student ID and verify your email to read educational
          notes.
        </p>
        <Suspense fallback={<p role="status">Loading secure verification…</p>}>
          <Verification />
        </Suspense>
        <div className="flex flex-wrap gap-5 text-sm text-accent">
          <Link href="/login">Staff sign-in</Link>
          <Link href="/recover">Account recovery</Link>
          <Link href="/privacy">Privacy</Link>
        </div>
      </section>
    </main>
  );
}
