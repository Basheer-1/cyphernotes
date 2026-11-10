import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getStaff } from "@/lib/auth/staff";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { LoginForm } from "./login-form";

export const metadata = { title: "Staff sign in" };

async function SignIn() {
  const staff = await getStaff();
  if (staff) redirect(staff.role === "admin" ? "/admin" : "/staff");
  return <LoginForm configured={Boolean(getSupabaseConfig())} />;
}

export default function LoginPage() {
  return (
    <main className="mx-auto w-full max-w-lg px-4 py-16 sm:py-24">
      <section
        className="glass-panel p-6 sm:p-10"
        aria-labelledby="login-title"
      >
        <p className="mb-3 text-sm font-medium tracking-widest text-accent uppercase">
          CypherNotes staff
        </p>
        <h1 id="login-title" className="font-heading text-3xl font-bold">
          Welcome back.
        </h1>
        <p className="mt-3 text-muted">
          Students and approved contributors use Student ID + email OTP.
          Existing administrator and legacy staff accounts can continue below.
        </p>
        <Link
          href="/verify"
          className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-accent-fill px-5 py-3 text-white"
        >
          Continue with Student ID
        </Link>
        <Suspense
          fallback={<p className="mt-8 text-muted">Loading sign-in…</p>}
        >
          <SignIn />
        </Suspense>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-11 items-center text-sm text-accent"
        >
          Back to home
        </Link>
      </section>
    </main>
  );
}
