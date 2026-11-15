import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/staff";
import { invokeNoteMedia } from "@/lib/media/staff-storage";
import { ActionForm } from "@/components/staff/action-form";
import { copyNoteToR2 } from "./actions";
import { FinalR2Audit } from "./final-audit";
import { R2ReaderCanary } from "./reader-canary";

export const metadata = { title: "Note storage migration", robots: { index: false, follow: false } };
async function StorageStatus() {
  await requireAdmin();
  const db = await createClient();
  const [status, notes, pages, originals, incomplete] = await Promise.all([
    invokeNoteMedia(db, { op: "storage-status" }).catch(() => null),
    db.from("notes").select("id,title,status").order("id").limit(1000),
    db.from("note_pages").select("note_id", { count: "exact", head: true }),
    db.from("note_files").select("note_id", { count: "exact", head: true }),
    db.from("note_renders").select("note_id", { count: "exact", head: true }).neq("state", "ready"),
  ]);
  if (notes.error || pages.error || originals.error || incomplete.error) throw new Error("Unable to load storage inventory.");
  return <>
    <p className="mt-4 text-muted">Current provider: {status?.provider ?? "status unavailable — deploy the updated note-media function first"}.</p>
    <p className="mt-3 text-muted">R2 configuration: {status?.r2Configured ? "present" : "not ready"}. Copying preserves the source files and verifies SHA-256 checksums. Pause note uploads and edits during the final inventory and provider switch.</p>
    <div className="mt-5 rounded-xl border border-line p-4 text-sm text-muted">Current inventory: {notes.data.length} notes, {originals.count ?? "?"} original PDFs, {pages.count ?? "?"} WebP pages, and {incomplete.count ?? "?"} incomplete renders. Copy each note including drafts. Pause note uploads and edits during final inventory and cutover. This page does not delete or switch provider.</div>
    {status?.r2Configured && status.provider === "supabase" && (
      <div className="mt-6"><R2ReaderCanary notes={notes.data.map(note => ({ id: note.id, title: note.title, status: note.status }))} /></div>
    )}
    {status?.r2Configured && status.provider === "supabase" && (
      <div className="mt-6"><FinalR2Audit notes={notes.data.map(note => ({ id: note.id, title: note.title }))} /></div>
    )}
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
