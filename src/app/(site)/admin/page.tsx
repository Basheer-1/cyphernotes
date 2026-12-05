import { Suspense } from "react";
import Link from "next/link";
import { requireContentAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { logout } from "@/app/(site)/login/actions";
import { CouncilAccountProvisioning } from "./council/provisioning";
export const metadata = { title: "Admin dashboard" };
async function Dashboard() {
  const staff = await requireContentAdmin();
  const db = await createClient();
  const results = await Promise.all([
    db.from("departments").select("id", { count: "exact", head: true }),
    db.from("subjects").select("id", { count: "exact", head: true }),
    db
      .from("notes")
      .select("id", { count: "exact", head: true })
      .eq("status", "draft"),
  ]);
  if (results.some((r) => r.error))
    throw new Error("Unable to load the dashboard. Please retry.");
  return (
    <section className="glass-panel p-6 sm:p-10">
      <p className="text-sm font-medium text-accent">Administrator</p>
      <h1 className="mt-3 font-heading text-3xl font-bold">Admin dashboard</h1>
      <p className="mt-4 text-muted">
        Manage departments, subjects and private note drafts.
      </p>
      <dl className="my-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {["Departments", "Subjects", "Draft notes"].map((label, index) => (
          <div
            key={label}
            className="rounded-xl border border-line bg-surface-solid p-5"
          >
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="mt-2 font-heading text-3xl font-bold">
              {results[index].count ?? 0}
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-center gap-5">
        <Link
          href="/admin/catalogue"
          className="inline-flex min-h-11 items-center rounded-xl bg-accent-fill px-5 py-3 font-medium text-white"
        >
          Manage catalogue
        </Link>
        {staff.role === "admin" && <Link href="/admin/updates" className="text-accent">
          Updates Editors & permissions
        </Link>}
        <Link href="/updates/manage" className="text-accent">
          University Updates newsroom
        </Link>
        <Link href="/admin/mentorship" className="text-accent">Manage mentorship</Link>
        <Link href="/admin/contributors" className="text-accent">
          Contributor applications
        </Link>
        {staff.role === "admin" && <Link href="/admin/students" className="text-accent">
          Student access and recovery
        </Link>}
        <Link href="/admin/forum" className="text-accent">
          Community settings
        </Link>
        {staff.role === "admin" && <Link href="/admin/support" className="text-accent">
          Support payments and payment methods
        </Link>}
        {staff.role === "admin" && <Link href="/admin/messages" className="text-accent">
          Contact inbox
        </Link>}
        <Link href="/staff" className="text-accent">
          Manage notes
        </Link>
        <form action={logout}>
          <button className="min-h-11 rounded-xl border border-line bg-surface-solid px-5 py-3">
            Sign out
          </button>
        </form>
      </div>
      {staff.role === "admin" && <CouncilAccountProvisioning />}
    </section>
  );
}
export default function AdminPage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-16">
      <Suspense fallback={<p>Checking admin access…</p>}>
        <Dashboard />
      </Suspense>
    </main>
  );
}
