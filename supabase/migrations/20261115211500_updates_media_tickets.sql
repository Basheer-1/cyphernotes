-- Track private signed upload tickets for per-editor quotas and orphan cleanup.
-- Service role only. No student-facing API access or personal contact information.
begin;
create table if not exists public.update_cover_tickets (
  id uuid primary key default gen_random_uuid(),
  update_id uuid not null references public.university_updates(id) on delete cascade,
  actor_id uuid not null references auth.users(id),
  object_path text not null unique,
  expected_bytes integer not null check (expected_bytes between 50 and 3145728),
  used boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists update_cover_tickets_actor_idx
  on public.update_cover_tickets(actor_id,created_at desc);
create index if not exists update_cover_tickets_article_idx
  on public.update_cover_tickets(update_id);
alter table public.update_cover_tickets enable row level security;
revoke all on public.update_cover_tickets from anon,authenticated;
comment on table public.update_cover_tickets is
  'Private server-only rate limit and cleanup inventory for R2 cover image uploads.';
commit;