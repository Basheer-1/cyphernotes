import { requireAdmin } from "@/lib/auth/staff";
import { ActionForm } from "@/components/staff/action-form";
import { testR2Connection } from "./actions";
import { R2BrowserTest } from "./browser-test";

export const metadata = {
  title: "R2 Connection Diagnostic | SMIU Notes",
  robots: { index: false, follow: false },
};

/** Admin-only isolated connection diagnostic; not a migration or cutover. */
export default async function R2ConnectionTest() {
  await requireAdmin();
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
      <section className="glass-panel space-y-5 p-6 sm:p-10">
        <p className="text-sm font-semibold uppercase tracking-wider text-accent">Admin · Private storage</p>
        <h1 className="font-heading text-3xl font-bold">R2 connection test</h1>
        <p className="leading-7 text-muted">
          Verify that private R2 credentials can write, inspect, read and delete
          one tiny temporary test object. The test compares SHA-256 hashes,
          generates a short-lived private read URL and removes the test object.
        </p>
        <p className="text-sm leading-6 text-muted">
          This does not migrate or modify any real note, PDF, WebP page,
          student record or database row. The live provider must remain Supabase.
          A passing server test does not yet prove browser CORS works.
        </p>
        <ActionForm
          action={testR2Connection}
          label="Test R2 connection safely"
          confirm="Run a temporary R2 object write/read/delete test? Live notes and the active storage provider will not change."
        >
          <input type="hidden" name="confirm" value="temporary-r2-probe" />
        </ActionForm>
        <R2BrowserTest />
      </section>
    </main>
  );
}
