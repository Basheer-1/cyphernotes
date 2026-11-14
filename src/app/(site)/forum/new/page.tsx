import { Suspense } from "react";
import Link from "next/link";
import { requireReader } from "@/lib/students/access";
import { ActionForm } from "@/components/staff/action-form";
import { Restriction } from "@/components/forum/restriction";
import { forumCategories, type ForumStatus } from "@/lib/forum/types";
import { postDiscussion } from "../actions";
export const metadata = { title: "Start a discussion" };
async function Content() {
  const { db } = await requireReader(),
    { data, error } = await db.rpc("forum_status");
  if (error) throw new Error("Unable to check forum access.");
  const s = data as ForumStatus;
  return (
    <section className="glass-panel p-6 sm:p-10">
      <Link href="/forum" className="text-sm text-accent">
        ← Community
      </Link>
      <h1 className="mt-5 text-3xl font-bold">Start a discussion</h1>
      <p className="my-5 text-sm leading-relaxed text-muted">
        Your verified name and optional profile picture appear beside your
        posts. Share useful questions and explanations; keep personal details
        private.
      </p>
      <Restriction status={s} />
      {s.can_post && (
        <ActionForm action={postDiscussion} label="Post discussion">
          <label className="block text-sm">
            Title
            <input
              name="title"
              required
              minLength={3}
              maxLength={160}
              className="vip-input mt-2"
              placeholder="A clear, specific question"
            />
          </label>
          <label className="block text-sm">
            Category
            <select name="category" className="vip-input mt-2">
              {forumCategories
                .filter((c) => s.is_admin || c[0] !== "announcements")
                .map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
            </select>
          </label>
          <label className="block text-sm">
            Message
            <textarea
              name="body"
              rows={8}
              required
              minLength={10}
              maxLength={6000}
              className="vip-input mt-2"
              placeholder="Explain what you have tried or what you would like to discuss…"
            />
          </label>
          <p className="text-xs text-muted">
            Plain text only. Up to 3 new discussions per hour.
          </p>
        </ActionForm>
      )}
    </section>
  );
}
export default function NewDiscussion() {
  return (
    <main className="view-page view-discussion mx-auto max-w-3xl px-4 py-12">
      <Suspense fallback={<p>Checking forum access…</p>}>
        <Content />
      </Suspense>
    </main>
  );
}
