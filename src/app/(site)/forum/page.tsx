import { Suspense } from "react";
import Link from "next/link";
import { getReader } from "@/lib/students/access";
import { createClient } from "@/lib/supabase/server";
import { AuthPrompt } from "@/components/auth/auth-prompt";
import { Avatar } from "@/components/ui/avatar";
import { Reveal } from "@/components/ui/reveal";
import { Restriction } from "@/components/forum/restriction";
import {
  forumCategories,
  forumDate,
  type Thread,
  type ForumStatus,
} from "@/lib/forum/types";
import { publicPageMetadata } from "@/lib/seo";
export const metadata = publicPageMetadata("/forum", "Community forum", "Read student discussions about SMIU courses and study resources. Sign in with a verified student account to participate.");
async function Content({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    category?: string;
    page?: string;
    archive?: string;
  }>;
}) {
  const reader = await getReader();
  const db = reader?.db ?? await createClient();
  const p = await searchParams,
    q = (p.q ?? "").slice(0, 100),
    category = forumCategories.some((c) => c[0] === p.category)
      ? p.category!
      : "",
    page = Math.max(
      1,
      Math.min(10000, Number.parseInt(p.page ?? "1", 10) || 1),
    );
  const sr = reader
    ? await db.rpc("forum_status")
    : { data: { can_post: false, is_admin: false, restriction: null }, error: null };
  if (sr.error) throw new Error("Unable to load community access.");
  const status = sr.data as ForumStatus,
    archive = p.archive === "1" && status.is_admin;
  const result = await db.rpc("forum_list", {
    p_query: q,
    p_category: category,
    p_page: page,
    p_archive: archive,
  });
  if (result.error) throw new Error("Unable to load discussions.");
  const threads = result.data as Thread[];
  const href = (n: number) =>
    `/forum?${new URLSearchParams({ q, category, page: String(n), ...(archive ? { archive: "1" } : {}) })}`;
  return (
    <div className="space-y-6">
      <section className="glass-panel p-7 sm:p-10">
        <p className="text-sm font-medium uppercase tracking-widest text-accent">
          Learn together
        </p>
        <h1 className="mt-3 text-4xl font-bold">
          {archive ? "Community archive" : "The study room."}
        </h1>
        <p className="mt-4 max-w-2xl leading-relaxed text-muted">
          Ask a question, help a classmate, or share a useful study idea. Keep
          discussions respectful and avoid posting private contact details.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-5">
          {!reader ? <AuthPrompt label="Start a discussion" /> : status.can_post && (
            <Link
              href="/forum/new"
              className="inline-flex min-h-11 items-center rounded-xl bg-accent-fill px-5 py-3 font-medium text-white"
            >
              Start a discussion
            </Link>
          )}
          {status.is_admin && (
            <Link href="/admin/forum" className="text-sm text-accent">
              Community settings
            </Link>
          )}
          {archive && (
            <Link href="/forum" className="text-sm text-accent">
              Back to discussions
            </Link>
          )}
        </div>
      </section>
      <Restriction status={status} />
      {reader && !status.can_post && !status.restriction && (
        <p className="glass-panel p-5 text-sm text-muted">Posting is available after Student Card verification. You can read discussions now.{" "}<Link href="/profile/verification" className="font-medium text-accent underline">Verify your Student ID</Link>.</p>
      )}
      <form
        action="/forum"
        className="glass-panel grid gap-4 p-5 sm:grid-cols-[1fr_auto_auto]"
      >
        {archive && <input type="hidden" name="archive" value="1" />}
        <label className="text-sm">
          Search discussions
          <input
            type="search"
            name="q"
            maxLength={100}
            defaultValue={q}
            placeholder="What are you studying?"
            className="vip-input mt-2"
          />
        </label>
        <label className="text-sm">
          Category
          <select
            name="category"
            defaultValue={category}
            className="vip-input mt-2"
          >
            <option value="">All categories</option>
            {forumCategories.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button className="min-h-11 self-end rounded-xl bg-accent-fill px-5 py-3 text-white">
          Search
        </button>
      </form>
      <div className="space-y-4">
        {threads.slice(0, 24).map((t) => (
          <Reveal key={t.id}>
            <article className="glass-panel interactive-card p-6">
              <div className="flex items-center gap-3">
                <Avatar
                  name={t.author_name}
                  id={t.author_profile_id}
                  version={t.avatar_version}
                  size={36}
                />
                <div className="min-w-0 text-xs text-muted">
                  <p className="break-words font-medium text-foreground">
                    {t.author_name}
                  </p>
                  <p className="mt-1">{forumDate(t.created_at)}</p>
                </div>
                <span className="ml-auto text-xs capitalize text-accent">
                  {t.category}
                </span>
              </div>
              <h2 className="mt-4 break-words text-xl font-semibold">
                <Link href={`/forum/${t.id}`} className="hover:text-accent">
                  {t.title}
                </Link>
              </h2>
              <p className="mt-3 break-words text-sm leading-relaxed text-muted">
                {t.preview}
              </p>
              <p className="mt-4 text-xs text-accent">
                {t.pinned ? "Pinned · " : ""}
                {t.locked ? "Locked · " : ""}
                {t.hidden ? "Archived · " : ""}
                {t.replies} {t.replies === 1 ? "reply" : "replies"}
              </p>
            </article>
          </Reveal>
        ))}
      </div>
      {!threads.length && (
        <p className="glass-panel p-8 text-muted">
          {archive
            ? "No archived discussions."
            : "No discussions match. Start a thoughtful question to get the conversation going."}
        </p>
      )}
      <nav aria-label="Discussion pages" className="flex gap-6 text-sm">
        {page > 1 && (
          <Link href={href(page - 1)} className="text-accent">
            Previous
          </Link>
        )}
        <span className="text-muted">Page {page}</span>
        {threads.length > 24 && (
          <Link href={href(page + 1)} className="text-accent">
            Next →
          </Link>
        )}
      </nav>
    </div>
  );
}
export default function Forum(props: {
  searchParams: Promise<{
    q?: string;
    category?: string;
    page?: string;
    archive?: string;
  }>;
}) {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-12">
      <Suspense fallback={<p role="status">Loading community…</p>}>
        <Content {...props} />
      </Suspense>
    </main>
  );
}

