import { Suspense } from "react";
import Link from "next/link";
import { requireStaff } from "@/lib/auth/staff";
import { getCatalogue } from "@/lib/catalogue/data";
import { ActionForm } from "@/components/staff/action-form";
import { NoteFields } from "@/components/staff/fields";
import { createDraft } from "../actions";
export const metadata = { title: "New draft" };
async function NewDraft() {
  const staff = await requireStaff();
  const catalogue = await getCatalogue();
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
      {catalogue.subjects.length ? (
        <ActionForm action={createDraft} label="Create draft">
          <NoteFields {...catalogue} />
        </ActionForm>
      ) : (
        <p className="text-muted">
          No subjects have been added yet.{" "}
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
