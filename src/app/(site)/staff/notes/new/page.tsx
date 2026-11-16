import { Suspense } from "react";
import Link from "next/link";
import { requireStaff } from "@/lib/auth/staff";
import { getCatalogue } from "@/lib/catalogue/data";
import { getContributorScope, scopedCatalogue, scopeHelp } from "@/lib/notes/contributor-scope";
import { ActionForm } from "@/components/staff/action-form";
import { NoteFields } from "@/components/staff/fields";
import { createDraft } from "../actions";
export const metadata = { title: "New draft" };
async function NewDraft() {
  const staff = await requireStaff();
  const [catalogue, scope] = await Promise.all([getCatalogue(),getContributorScope()]);
  const options = scopedCatalogue(scope, catalogue.departments, catalogue.subjects);
  return (
    <section className="glass-panel p-6 sm:p-10">
      <Link href="/staff" className="text-sm text-accent">
        Back to workspace
      </Link>
      <h1 className="mt-5 font-heading text-3xl font-bold">Create a draft</h1>
      <p className="my-5 text-muted">
        Add the note details first, then upload your PDF. Drafts are private to
        you and administrators.
      </p>
      <p className="my-4 rounded-xl border border-line p-4 text-sm text-muted">{scopeHelp(scope)}</p>
      {options.subjects.length ? (
        <ActionForm action={createDraft} label="Create draft">
          <NoteFields {...options} />
        </ActionForm>
      ) : (
        <p className="text-muted">
          {!scope.eligible ? "Your upload permissions need confirmation." : "No subjects are catalogued for your assigned department and semester yet."}{" "}
          {staff.role === "admin" ? (
            <Link href="/admin/catalogue" className="text-accent">
              Set up the catalogue
            </Link>
          ) : (
            "Ask an administrator to add your subject."
          )}
        </p>
      )}
    </section>
  );
}
export default function NewDraftPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-16">
      <Suspense fallback={<p>Loading draft form…</p>}>
        <NewDraft />
      </Suspense>
    </main>
  );
}
