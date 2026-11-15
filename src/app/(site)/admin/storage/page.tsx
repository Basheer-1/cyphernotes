import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/staff";
import { invokeNoteMedia } from "@/lib/media/staff-storage";
import { ActionForm } from "@/components/staff/action-form";
import { copyNoteToR2 } from "./actions";

export const metadata = { title: "Note storage migration", robots: { index: false, follow: false } };
async function StorageStatus() {
  await requireAdmin();
  const db = await createClient();
  const [status, notes] = await Promise.all([
    invokeNoteMedia(db, { op: "storage-status" }).catch(() => null),
    db.from("notes").select("id,title,status").order("id").limit(1000),
  ]);
  if (notes.error) throw new Error("Unable to load storage inventory.");
  return <>
    <p className="mt-4 text-muted">Current provider: {status?.provider ?? "status unavailable — deploy the updated note-media function first"}.</p>
    <p className="mt-3 text-muted">R2 configuration: {status?.r2Configured ? "present" : "not ready"}. Copying preserves the source files and verifies SHA-256 checksums. Pause note uploads and edits during the final inventory and provider switch.</p>
    <div className="mt-5 rounded-xl border border-line p-4 text-sm text-muted">Seven source PDFs and 131 rendered WebP pages were confirmed in the latest production inventory. All seven note renders were ready. Re-check inventory and pause note edits before final cutover; draft notes must also be copied. This page copies to R2 only — it does not remove or switch anything.</div>
    <div className="mt-7 space-y-4">{notes.data.map(note => <section key={note.id} className="glass-panel p-5">
      <h2 className="font-semibold">{note.title}</h2>
      <p className="my-3 text-sm text-muted">{note.status}</p>
      {status?.r2Configured && status.provider === "supabase" ? <ActionForm action={copyNoteToR2} label="Copy and SHA-256 verify this note" confirm="Copy this note and every rendered page to the private R2 bucket? Supabase source objects will remain untouched.">
        <input type="hidden" name="id" value={note.id} />
      </ActionForm> : <p className="text-sm text-muted">Copying is available after R2 setup, while Supabase is primary.</p>}
    </section>)}</div>
  </>;
}
export default function StoragePage() {
  return <main className="mx-auto w-full max-w-4xl px-4 py-10">
    <h1 className="text-3xl font-bold">Private note storage</h1>
    <Suspense fallback={<p role="status">Loading storage inventory…</p>}><StorageStatus /></Suspense>
  </main>;
}
