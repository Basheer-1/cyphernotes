import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getReader } from "@/lib/students/access";
import { createClient } from "@/lib/supabase/server";
import { AuthPrompt } from "@/components/auth/auth-prompt";
import { UUID } from "@/lib/notes/validation";
import { Avatar } from "@/components/ui/avatar";
import { ActionForm } from "@/components/staff/action-form";
import { Moderation, OwnRemoval } from "@/components/forum/moderation";
import { Restriction } from "@/components/forum/restriction";
import {
  forumDate,
  type Thread,
  type Reply,
  type ForumStatus,
} from "@/lib/forum/types";
import { postReply } from "../actions";
import { publicPageMetadata } from "@/lib/seo";
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  return publicPageMetadata(`/forum/${id}`, "Community discussion", "Read this SMIU student community discussion. Sign in with a verified student account to reply.");
}
async function Content({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const reader = await getReader();
  const db = reader?.db ?? await createClient();
  const { id } = await params;
  const p = await searchParams;
  if (!UUID.test(id)) notFound();
  const page = Math.max(
    1,
    Math.min(10000, Number.parseInt(p.page ?? "1", 10) || 1),
  );
  const [result, sr] = await Promise.all([
    db.rpc("forum_thread", { p_id: id, p_page: page }),
    reader ? db.rpc("forum_status") : Promise.resolve({ data: { can_post: false, is_admin: false, restriction: null }, error: null }),
  ]);
  if (result.error || sr.error)
    throw new Error("Unable to load this discussion.");
  if (!result.data?.thread) notFound();
  const { thread: t, replies } = result.data as {
      thread: Thread;
      replies: Reply[];
    },
    status = sr.data as ForumStatus;
  return (
    <div className="space-y-6">
      <Link
        href="/forum"
        className="inline-flex min-h-11 items-center text-sm text-accent"
      >
        ← Community
      </Link>
      <article className="glass-panel p-6 sm:p-9">
        <p className="text-xs capitalize text-accent">
          {t.category}
          {t.pinned ? " · Pinned" : ""}
          {t.locked ? " · Locked" : ""}
          {t.hidden ? " · Archived" : ""}
        </p>
        <h1 className="mt-3 break-words text-3xl font-bold">{t.title}</h1>
        <div className="mt-5 flex items-center gap-3">
          <Avatar
            name={t.author_name}
            id={t.author_profile_id}
            version={t.avatar_version}
          />
          <div className="min-w-0 text-xs text-muted">
            <p className="break-words font-medium text-foreground">
              {t.author_name}
            </p>
            <p className="mt-1">{forumDate(t.created_at)}</p>
          </div>
        </div>
        <p className="mt-7 whitespace-pre-wrap break-words leading-relaxed">
          {t.body}
        </p>
        {status.is_admin && (
          <>
            <Moderation
              target={t.id}
              kind="thread"
              hidden={t.hidden}
              locked={t.locked}
              pinned={t.pinned}
            />
            <Moderation target={t.author_profile_id} kind="member" />
          </>
        )}
        {t.own && !status.is_admin && status.can_post && (
          <OwnRemoval id={t.id} />
        )}
      </article>
      <section aria-labelledby="replies-heading">
        <h2 id="replies-heading" className="mb-5 text-xl font-semibold">
          Replies
        </h2>
        <div className="space-y-4">
          {replies.slice(0, 25).map((reply) => (
            <article
              key={reply.id}
              className={`glass-panel p-6 ${reply.hidden ? "border-dashed opacity-70" : ""}`}
            >
              <div className="flex items-center gap-3">
                <Avatar
                  name={reply.author_name}
                  id={reply.author_profile_id}
                  version={reply.avatar_version}
                  size={36}
                />
                <div className="min-w-0 text-xs text-muted">
                  <p className="break-words font-medium text-foreground">
                    {reply.author_name}
                    {reply.hidden ? " · Hidden" : ""}
                  </p>
                  <p className="mt-1">{forumDate(reply.created_at)}</p>
                </div>
              </div>
              <p className="mt-4 whitespace-pre-wrap break-words leading-relaxed">
                {reply.body}
              </p>
              {status.is_admin && (
                <>
                  <Moderation
                    target={reply.id}
                    kind="reply"
                    hidden={reply.hidden}
                  />
                  <Moderation target={reply.author_profile_id} kind="member" />
                </>
              )}
              {reply.own &&
                !status.is_admin &&
                status.can_post &&
                !reply.hidden && <OwnRemoval id={reply.id} reply />}
            </article>
          ))}
        </div>
        {!replies.length && (
          <p className="glass-panel p-6 text-muted">No replies yet.</p>
        )}
        <nav aria-label="Reply pages" className="mt-5 flex gap-6 text-sm">
          {page > 1 && (
            <Link
              href={`/forum/${id}?page=${page - 1}`}
              className="text-accent"
            >
              Previous
            </Link>
          )}
          <span className="text-muted">Page {page}</span>
          {replies.length > 25 && (
            <Link
              href={`/forum/${id}?page=${page + 1}`}
              className="text-accent"
            >
              Next
            </Link>
          )}
        </nav>
      </section>
      <Restriction status={status} />
      {reader && !status.can_post && !status.restriction && (
        <p className="glass-panel p-5 text-sm text-muted">To reply, first complete your Student Card verification.{" "}<Link href="/profile/verification" className="font-semibold text-accent underline">Check verification status</Link>.</p>
      )}
      {!t.hidden && !t.locked && status.can_post ? (
        <section className="glass-panel p-6">
          <h2 className="mb-4 text-xl font-semibold">Add a reply</h2>
          <ActionForm action={postReply} label="Post reply">
            <input type="hidden" name="thread" value={t.id} />
            <label className="block text-sm">
              Your reply
              <textarea
                name="body"
                rows={5}
                required
                maxLength={3000}
                className="vip-input mt-2"
              />
            </label>
          </ActionForm>
        </section>
      ) : t.locked || t.hidden ? (
        <p className="text-sm text-muted">
          This discussion is closed to replies.
        </p>
      ) : !reader ? (
        <section className="glass-panel p-6">
          <h2 className="mb-4 text-lg font-semibold">Want to reply?</h2>
          <AuthPrompt label="Sign in to reply" />
        </section>
      ) : null}
    </div>
  );
}
export default function Discussion(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10">
      <Suspense fallback={<p role="status">Loading discussion…</p>}>
        <Content {...props} />
      </Suspense>
    </main>
  );
}

