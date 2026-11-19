import { Suspense } from "react";
import Link from "next/link";
import { requireContentAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/staff/action-form";
import { moderateForum } from "@/app/(site)/forum/actions";
import { forumDate, type ForumEvent } from "@/lib/forum/types";
export const metadata = { title: "Community settings" };
async function Content() {
  await requireContentAdmin();
  const db = await createClient(),
    result = await db.rpc("forum_admin_queue");
  if (result.error) throw new Error("Unable to load moderation settings.");
  const data = result.data as {
    restrictions: {
      profile_id: string;
      name: string;
      reason: string;
      until_at: string | null;
    }[];
    events: ForumEvent[];
  };
  return (
    <section className="glass-panel space-y-8 p-6 sm:p-10">
      <div>
        <Link href="/admin" className="text-sm text-accent">
          ← Admin dashboard
        </Link>
        <h1 className="mt-5 text-3xl font-bold">Community settings</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Pin or lock discussions, hide posts, and restrict a member from the
          controls beside their posts. Forum bans/timeouts restrict posting
          only; notes remain accessible.
        </p>
        <div className="mt-4 flex gap-5 text-sm">
          <Link href="/forum" className="text-accent">
            Open community
          </Link>
          <Link href="/forum?archive=1" className="text-accent">
            Archived discussions
          </Link>
        </div>
      </div>
      <section>
        <h2 className="mb-4 text-xl font-semibold">
          Active posting restrictions
        </h2>
        {!data.restrictions.length && (
          <p className="text-sm text-muted">No active restrictions.</p>
        )}
        <div className="space-y-5">
          {data.restrictions.map((m) => (
            <div
              key={m.profile_id}
              className="rounded-xl border border-line p-5"
            >
              <h3 className="font-medium">{m.name}</h3>
              <p className="my-2 break-words text-sm text-muted">
                {m.until_at
                  ? `Until ${forumDate(m.until_at)}`
                  : "Banned until removed"}{" "}
                · {m.reason}
              </p>
              <ActionForm action={moderateForum} label="Remove restriction">
                <input type="hidden" name="operation" value="unban" />
                <input type="hidden" name="target" value={m.profile_id} />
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
            </div>
          ))}
        </div>
      </section>
      <section className="rounded-xl border border-line p-5">
        <h2 className="text-xl font-semibold">Clear community</h2>
        <p className="my-3 text-sm leading-relaxed text-muted">
          Archive all current discussions and their replies. Content stays
          recoverable: open Archived discussions and restore a thread using its
          moderator controls.
        </p>
        <ActionForm
          action={moderateForum}
          label="Archive all discussions"
          confirm="Archive every current discussion? You can restore discussions from the archive."
        >
          <input type="hidden" name="operation" value="clear" />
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
      </section>
      <section>
        <h2 className="mb-4 text-xl font-semibold">Recent moderation</h2>
        {data.events.length ? (
          <ul className="divide-y divide-line">
            {data.events.map((e, i) => (
              <li key={i} className="py-3 text-sm">
                <p className="font-medium capitalize">
                  {e.action.replaceAll("_", " ")} · {forumDate(e.created_at)}
                </p>
                <p className="mt-1 break-words text-muted">{e.reason}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">No moderation actions yet.</p>
        )}
      </section>
    </section>
  );
}
export default function CommunitySettings() {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-12">
      <Suspense fallback={<p>Checking administrator access…</p>}>
        <Content />
      </Suspense>
    </main>
  );
}
