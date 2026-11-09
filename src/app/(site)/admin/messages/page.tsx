import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/staff/action-form";
import { contactTopics, type ContactTopic } from "@/lib/contact/validation";
import { manageMessage } from "./actions";
export const metadata = {
  title: "Contact inbox",
  robots: { index: false, follow: false },
};
async function Inbox({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; status?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const page = /^[1-9]\d{0,3}$/.test(params.page ?? "")
    ? Number(params.page)
    : 1;
  const status = params.status === "unread" ? "unread" : "all";
  const db = await createClient();
  let query = db
    .from("contact_messages")
    .select("id,name,email,topic,message,subject,student_id,created_at,read_at")
    .order("created_at", { ascending: false })
    .order("id");
  if (status === "unread") query = query.is("read_at", null);
  const { data, error } = await query.range((page - 1) * 20, page * 20);
  if (error) throw new Error("Unable to load messages. Please try again.");
  return (
    <div className="space-y-6">
      <section className="glass-panel p-6 sm:p-10">
        <Link href="/admin" className="text-sm text-accent">
          Back to admin dashboard
        </Link>
        <h1 className="mt-5 text-3xl font-bold">Contact inbox</h1>
        <p className="mt-3 text-muted">
          Private messages for administrators. Review requests, mark them as
          read and delete them when they are no longer needed.
        </p>
        <nav aria-label="Message filters" className="mt-5 flex gap-6">
          <Link
            href="/admin/messages"
            aria-current={status === "all" ? "page" : undefined}
            className="text-accent"
          >
            All messages
          </Link>
          <Link
            href="/admin/messages?status=unread"
            aria-current={status === "unread" ? "page" : undefined}
            className="text-accent"
          >
            Unread
          </Link>
        </nav>
      </section>
      {data.length ? (
        data.slice(0, 20).map((item) => (
          <article key={item.id} className="glass-panel p-6 sm:p-8">
            <p className="text-sm text-accent">
              {item.read_at ? "Read" : "Unread"} ·{" "}
              {contactTopics[item.topic as ContactTopic] ?? "Other"}
            </p>
            <h2 className="mt-3 break-words text-xl font-semibold">
              {item.name}
            </h2>
            <p className="mt-2 break-all text-sm text-muted">{item.email}</p>
            {item.student_id && (
              <p className="mt-2 break-all text-sm text-muted">
                Student ID: {item.student_id}
              </p>
            )}
            {item.subject && (
              <h3 className="mt-4 break-words font-semibold">{item.subject}</h3>
            )}
            <p className="mt-2 text-xs text-muted">
              <time dateTime={item.created_at}>
                {new Date(item.created_at)
                  .toISOString()
                  .replace("T", " ")
                  .slice(0, 16)}{" "}
                UTC
              </time>
            </p>
            <p className="my-6 whitespace-pre-wrap break-words leading-relaxed">
              {item.message}
            </p>
            <div className="flex flex-wrap gap-5">
              <ActionForm
                action={manageMessage}
                label={item.read_at ? "Mark unread" : "Mark read"}
              >
                <input type="hidden" name="id" value={item.id} />
                <input
                  type="hidden"
                  name="operation"
                  value={item.read_at ? "unread" : "read"}
                />
              </ActionForm>
              <ActionForm
                action={manageMessage}
                label="Delete message"
                confirm="Permanently delete this contact message? This cannot be undone."
              >
                <input type="hidden" name="id" value={item.id} />
                <input type="hidden" name="operation" value="delete" />
              </ActionForm>
            </div>
          </article>
        ))
      ) : (
        <p className="glass-panel p-6 text-muted">No messages on this page.</p>
      )}
      <nav
        aria-label="Inbox pages"
        className="flex flex-wrap items-center gap-6 text-sm"
      >
        {page > 1 && (
          <Link
            href={`/admin/messages?page=${page - 1}&status=${status}`}
            className="text-accent"
          >
            Previous
          </Link>
        )}
        <span className="text-muted">Page {page}</span>
        {data.length > 20 && (
          <Link
            href={`/admin/messages?page=${page + 1}&status=${status}`}
            className="text-accent"
          >
            Next
          </Link>
        )}
      </nav>
    </div>
  );
}
export default function MessagesPage(props: {
  searchParams: Promise<{ page?: string; status?: string }>;
}) {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6">
      <Suspense fallback={<p role="status">Checking inbox access…</p>}>
        <Inbox {...props} />
      </Suspense>
    </main>
  );
}
