import { formatDateTimePK } from "@/lib/date-format";
import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/staff/action-form";
import { deleteReviewedCardImage, deleteAllReviewedCardImages } from "./actions";

export const metadata = {
  title: "Student Card review history",
  robots: { index: false, follow: false },
};

type Evidence = {
  student_id: string;
  student_name: string;
  department: string | null;
  verification_status: string;
  decision: "approved" | "rejected";
  submitted_at: string;
  reviewed_at: string | null;
  reason: string | null;
  image_available: boolean;
  evidence_path: string;
};

async function Archive({ searchParams }: { searchParams: Promise<{page?: string}> }) {
  await requireAdmin();
  const raw = (await searchParams).page || "1";
  const page = /^\d{1,4}$/.test(raw) ? Math.max(1, Number(raw)) : 1;
  const db = await createClient();
  const { data, error } = await db.rpc("admin_retained_student_cards", { p_page: page });
  if (error) throw new Error("Student Card evidence records are unavailable.");
  const records = (data ?? []) as Evidence[];
  const hasNext = records.length > 20;
  return (
    <section className="glass-panel space-y-6 p-6 sm:p-10">
      <Link href="/admin/students/verification" className="text-sm text-accent">← Verification queue</Link>
      <h1 className="font-heading text-3xl font-bold">Student Card review history</h1>
      <p className="text-sm leading-relaxed text-muted">
        This admin-only log keeps the review decision and date, not an ongoing
        requirement to retain uploaded identity images. Cards reviewed after the
        cleanup update are deleted from Storage. Previously retained cards may
        be removed individually below; deletion is permanent.
      </p>
      {records.some((record) => record.image_available) && (
        <div className="rounded-xl border border-line bg-surface p-5">
          <h2 className="text-lg font-semibold">Clear reviewed card images</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Delete all approved/rejected Student Card images still held in private Storage.
            Pending Student Card uploads, account verification, Student IDs and review
            history will not be changed. The deletion is permanent.
          </p>
          <div className="mt-4">
            <ActionForm
              action={deleteAllReviewedCardImages}
              label="Delete all reviewed images"
              confirm="Permanently delete ALL already-approved/rejected Student Card images? Pending reviews are excluded and account status/history remain unchanged."
            >
              <input type="hidden" name="confirm" value="reviewed-only" />
            </ActionForm>
          </div>
        </div>
      )}
      {!records.length && (
        <p className="rounded-xl border border-line p-5 text-muted">No Student Card reviews found.</p>
      )}
      <div className="space-y-6">
        {records.slice(0, 20).map((record) => (
          <article key={record.student_id} className="space-y-3 rounded-xl border border-line bg-surface-solid p-5">
            <h2 className="break-words text-lg font-semibold">{record.student_name}</h2>
            <p className="break-all text-sm">{record.student_id} · {record.department || "Department unavailable"}</p>
            <p className="text-sm capitalize">Decision: {record.decision} · Current status: {record.verification_status}</p>
            {record.reviewed_at && (
              <p className="text-sm text-muted">
                Reviewed {formatDateTimePK(record.reviewed_at)}
              </p>
            )}
            {record.image_available ? (
              <>
                <p className="text-sm font-medium">Previously retained Student Card (private)</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/admin/student-card/evidence?path=${encodeURIComponent(record.evidence_path)}`}
                  alt="Private student identity card for administrator verification"
                  loading="lazy"
                  className="max-h-80 max-w-full rounded-lg border border-line object-contain"
                />
                <ActionForm
                  action={deleteReviewedCardImage}
                  label="Delete stored image"
                  confirm="Permanently delete this reviewed Student Card image? The review record and Student ID will remain, but the image cannot be recovered."
                >
                  <input type="hidden" name="path" value={record.evidence_path} />
                </ActionForm>
              </>
            ) : (
              <p className="text-sm text-muted">
                Image removed after review, or no longer available in Storage.
              </p>
            )}
          </article>
        ))}
      </div>
      <nav aria-label="Archive pages" className="flex gap-6 text-sm">
        {page > 1 && <Link href={`/admin/students/cards?page=${page-1}`} className="text-accent">Previous</Link>}
        <span className="text-muted">Page {page}</span>
        {hasNext && <Link href={`/admin/students/cards?page=${page+1}`} className="text-accent">Next</Link>}
      </nav>
    </section>
  );
}

export default function StudentCardArchive(props: { searchParams: Promise<{page?: string}> }) {
  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <Suspense fallback={<p role="status">Loading private verification archive…</p>}>
        <Archive {...props} />
      </Suspense>
    </main>
  );
}
