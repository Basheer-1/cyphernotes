import { Suspense } from "react";
import Link from "next/link";
import { requireContentAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/staff/action-form";
import type { Application, ContributorEvent } from "@/lib/contributors/types";
import { UUID } from "@/lib/notes/validation";
import { reviewApplication, revokeContributor, unlinkContributorPhone } from "./actions";
export const metadata = { title: "Contributor applications" };
async function Content({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; status?: string; history?: string }>;
}) {
  const staff = await requireContentAdmin();
  const db = await createClient(),
    p = await searchParams;
  const page = Math.max(
      1,
      Math.min(10000, Number.parseInt(p.page ?? "1", 10) || 1),
    ),
    status = [
      "active",
      "pending",
      "under_review",
      "approved",
      "rejected",
      "all",
      "members",
    ].includes(p.status ?? "")
      ? p.status!
      : "active";
  const result = await db.rpc("contributor_admin_list", {
    p_page: page,
    p_status: status,
  });
  if (result.error) throw new Error("Unable to load contributor applications.");
  const { applications, members } = result.data as {
    applications: Application[];
    members: { user_id: string; name: string; source: string }[];
  };
  let history: ContributorEvent[] = [];
  if (UUID.test(p.history ?? "")) {
    const h = await db.rpc("contributor_admin_history", { p_user: p.history });
    if (h.error) throw new Error("Unable to load history.");
    history = h.data;
  }
  const href = (n: number) => `/admin/contributors?status=${status}&page=${n}`;
  return (
    <section className="glass-panel p-6 sm:p-10">
      <Link href="/admin" className="text-sm text-accent">
        ← Admin dashboard
      </Link>
      <h1 className="mt-5 text-3xl font-bold">Contributor applications</h1>
      {staff.role === "admin" && <Link href="/admin/contributors/semester" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-accent-fill px-5 py-3 font-semibold text-white">Assign contributor semester →</Link>}
      <p className="mt-3 text-sm text-muted">
        Identity comes from the verified student binding. Contact details are
        visible only to administrators. Decisions take effect on the next
        authorized request.
      </p>
      <form className="my-6 flex flex-wrap items-end gap-3">
        <label className="text-sm">
          Show
          <select
            name="status"
            defaultValue={status}
            className="vip-input mt-2"
          >
            {[
              "active",
              "pending",
              "under_review",
              "approved",
              "rejected",
              "all",
              "members",
            ].map((s) => (
              <option key={s} value={s}>
                {s === "members"
                  ? "Current contributors"
                  : s.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
        <button className="min-h-11 rounded-xl bg-accent-fill px-5 py-3 text-white">
          Filter
        </button>
      </form>
      <div className="space-y-5">
        {applications.slice(0, 20).map((a) => (
          <article
            key={a.id}
            className="rounded-2xl border border-line bg-surface-solid p-5"
          >
            <h2 className="break-words text-lg font-semibold">
              {a.student_name}
            </h2>
            <p className="mt-2 break-all text-sm text-muted">
              {a.student_id} · {a.verified_email}
            </p>
            <p className="mt-2 text-sm">
              {a.department || "Department not specified"} ·{" "}
              <span className="capitalize">
                {a.status.replaceAll("_", " ")}
              </span>
            </p>
            <p className="mt-2 text-sm">
              Phone:{" "}
              {a.phone ? (
                <a href={`tel:${a.phone}`} className="text-accent underline">{a.phone}</a>
              ) : (
                <span className="text-muted">Needs unique number update — contributor access preserved</span>
              )}
            </p>
            {a.phone && staff.role === "admin" && (
              <details className="my-4 rounded-xl border border-line p-4">
                <summary className="cursor-pointer text-sm font-semibold text-accent">Correct / unlink this phone</summary>
                <p className="mt-3 text-xs text-muted">
                  Use only for a mistaken or test account number. This frees the number for a legitimate student
                  without deleting the application, account, existing notes or contributor role.
                </p>
                <div className="mt-3">
                  <ActionForm action={unlinkContributorPhone} label="Unlink phone only"
                    confirm="Unlink this application’s mobile number? The number will be available to another student. The account and notes remain unchanged.">
                    <input type="hidden" name="application_id" value={a.id} />
                    <label className="block text-sm">
                      Reason (required for audit)
                      <input name="reason" required minLength={5} maxLength={500} className="vip-input mt-2"
                        placeholder="Mistaken test account association" />
                    </label>
                  </ActionForm>
                </div>
              </details>
            )}
            {a.reason && (
              <p className="my-4 break-words text-sm text-muted">{a.reason}</p>
            )}
            {a.decision_reason && (
              <p className="my-3 break-words text-sm">
                Decision: {a.decision_reason}
              </p>
            )}
            {a.user_id && (
              <Link
                href={`/admin/contributors?status=${status}&page=${page}&history=${a.user_id}`}
                className="my-3 inline-flex min-h-11 items-center text-sm text-accent"
              >
                Review history
              </Link>
            )}
            {["pending", "under_review"].includes(a.status) && (
              <ActionForm action={reviewApplication} label="Save decision">
                <input type="hidden" name="id" value={a.id} />
                <input type="hidden" name="expected" value={a.status} />
                <label className="block text-sm">
                  Decision
                  <select
                    name="status"
                    className="vip-input mt-2"
                    defaultValue={
                      a.status === "pending" ? "under_review" : "approved"
                    }
                  >
                    {a.status === "pending" && (
                      <option value="under_review">Under Review</option>
                    )}
                    <option value="approved">Approve</option>
                    <option value="rejected">Reject</option>
                  </select>
                </label>
                <label className="block text-sm">
                  Reason{" "}
                  <span className="text-muted">(required for rejection)</span>
                  <input
                    name="reason"
                    maxLength={500}
                    className="vip-input mt-2"
                  />
                </label>
              </ActionForm>
            )}
          </article>
        ))}
        {members.slice(0, 20).map((m) => (
          <article
            key={m.user_id}
            className="rounded-2xl border border-line bg-surface-solid p-5"
          >
            <h2 className="font-semibold">{m.name}</h2>
            <Link
              href={`/admin/contributors?status=members&page=${page}&history=${m.user_id}`}
              className="my-3 inline-flex min-h-11 items-center text-sm text-accent"
            >
              Review history
            </Link>
            <ActionForm
              action={revokeContributor}
              label="Revoke contributor access"
              confirm="Revoke contributor permissions? The account and existing notes will be preserved."
            >
              <input type="hidden" name="user" value={m.user_id} />
              <label className="block text-sm">
                Reason
                <input
                  name="reason"
                  required
                  minLength={5}
                  maxLength={500}
                  className="vip-input mt-2"
                />
              </label>
            </ActionForm>
          </article>
        ))}
        {!applications.length && !members.length && (
          <p className="rounded-xl border border-line p-6 text-muted">
            No records match this filter.
          </p>
        )}
      </div>
      <nav aria-label="Application pages" className="mt-6 flex gap-6 text-sm">
        {page > 1 && (
          <Link href={href(page - 1)} className="text-accent">
            Previous
          </Link>
        )}
        <span className="text-muted">Page {page}</span>
        {(applications.length > 20 || members.length > 20) && (
          <Link href={href(page + 1)} className="text-accent">
            Next
          </Link>
        )}
      </nav>
      {p.history && (
        <section className="mt-8 rounded-xl border border-line p-5">
          <h2 className="font-semibold">Review timeline</h2>
          {history.length ? (
            <ul className="mt-4 space-y-3 text-sm">
              {history.map((e, i) => (
                <li key={i} className="break-words">
                  <span className="capitalize">
                    {e.action.replaceAll("_", " ")}
                  </span>{" "}
                  ·{" "}
                  {new Date(e.created_at).toLocaleString("en-GB", {
                    timeZone: "Asia/Karachi",
                  })}
                  {e.reason && ` — ${e.reason}`}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted">No recorded decisions.</p>
          )}
        </section>
      )}
    </section>
  );
}
export default function AdminContributors(props: {
  searchParams: Promise<{ page?: string; status?: string; history?: string }>;
}) {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-12">
      <Suspense fallback={<p role="status">Checking administrator access…</p>}>
        <Content {...props} />
      </Suspense>
    </main>
  );
}
