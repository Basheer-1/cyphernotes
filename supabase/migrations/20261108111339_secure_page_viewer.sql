begin;
-- Existing `notes` bucket is retained as the private original-PDF bucket.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('note-pages','note-pages',false,1048576,array['image/webp']);
create table public.note_renders (
 id uuid primary key default gen_random_uuid(),
 note_id uuid not null unique references public.notes(id) on delete cascade,
 created_by uuid not null references auth.users(id),
 page_count integer not null check(page_count between 1 and 60),
 original_sha256 text not null check(original_sha256 ~ '^[a-f0-9]{64}$'),
 state text not null default 'uploading' check(state in ('uploading','verifying','ready','deleting')),
 locked_at timestamptz,
 total_bytes bigint check(total_bytes between 1 and 25165824),
 created_at timestamptz not null default now(),
 unique(id,note_id)
);
create index note_renders_creator_idx on public.note_renders(created_by);
create table public.note_pages (
 render_id uuid not null,
 note_id uuid not null,
 page_number integer not null check(page_number between 1 and 60),
 object_path text not null unique,
 width integer check(width between 1 and 1600),
 height integer check(height between 1 and 1600),
 size_bytes integer check(size_bytes between 1 and 1048576),
 primary key(render_id,page_number),
 foreign key(render_id,note_id) references public.note_renders(id,note_id) on delete cascade,
 check(object_path = note_id::text || '/' || render_id::text || '/' || page_number::text || '.webp')
);
create index note_pages_note_idx on public.note_pages(note_id);
alter table public.notes add column active_render_id uuid;
alter table public.notes add constraint notes_render_matches_note
 foreign key(active_render_id,id) references public.note_renders(id,note_id) deferrable initially deferred;
alter table public.note_renders enable row level security;
alter table public.note_pages enable row level security;
revoke all on public.note_renders,public.note_pages from anon,authenticated;
grant select on public.note_renders,public.note_pages to authenticated;
grant insert(id,note_id,created_by,page_count,original_sha256) on public.note_renders to authenticated;
grant insert(render_id,note_id,page_number,object_path) on public.note_pages to authenticated;
grant all on public.notes,public.note_files,public.note_renders,public.note_pages to service_role;
-- Public clients, including admins, cannot mark a conversion ready or publish via REST.
revoke insert,update on public.notes from authenticated;
grant insert(id,subject_id,contributor_id,title,description) on public.notes to authenticated;
grant update(title,description,subject_id) on public.notes to authenticated;
create function private.can_stage_pages(target uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.note_renders r join public.notes n on n.id=r.note_id
  where r.id=target and r.state='uploading' and n.status='draft'
   and private.can_manage_note(n.id));
$$;
create function private.original_is_mutable(target uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.notes n where n.id=target and n.status='draft'
  and private.can_manage_note(n.id)) and not exists(select 1 from public.note_renders where note_id=target);
$$;
revoke all on function private.can_stage_pages(uuid),private.original_is_mutable(uuid) from public;
grant execute on function private.can_stage_pages(uuid),private.original_is_mutable(uuid) to authenticated;
create policy renders_read on public.note_renders for select to authenticated using(private.can_read_note_file(note_id));
create policy renders_create on public.note_renders for insert to authenticated
 with check(created_by=(select auth.uid()) and private.original_is_mutable(note_id));
create policy pages_read on public.note_pages for select to authenticated using(private.can_read_note_file(note_id));
create policy pages_create on public.note_pages for insert to authenticated with check(private.can_stage_pages(render_id));
-- Page images are readable only through the TTL-limited Edge signer, including for staff.
create policy cypher_pages_insert on storage.objects for insert to authenticated
 with check(bucket_id='note-pages' and exists(select 1 from public.note_pages p where p.object_path=name and private.can_stage_pages(p.render_id)));
-- Sealed images cannot be updated/deleted with a staff session. Reset uses a guarded Edge Function.
drop policy cypher_pdf_insert on storage.objects;
drop policy cypher_pdf_delete on storage.objects;
create policy cypher_pdf_insert on storage.objects for insert to authenticated
 with check(bucket_id='notes' and exists(select 1 from public.note_files f where f.object_path=name and private.original_is_mutable(f.note_id)));
create policy cypher_pdf_delete on storage.objects for delete to authenticated
 using(bucket_id='notes' and exists(select 1 from public.note_files f where f.object_path=name and private.original_is_mutable(f.note_id)));
drop policy files_delete on public.note_files;
create policy files_delete on public.note_files for delete to authenticated using(private.original_is_mutable(note_id));
drop policy notes_delete on public.notes;
create policy notes_delete on public.notes for delete to authenticated
 using(status='draft' and private.can_manage_note(id));
create function public.begin_note_render(p_note_id uuid,p_page_count integer,p_sha256 text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare render_id uuid:=gen_random_uuid();
begin
 perform 1 from public.notes where id=p_note_id and status='draft' for update;
 if not found or not private.original_is_mutable(p_note_id) then
  raise insufficient_privilege using message='Editable draft required';
 end if;
 insert into public.note_renders(id,note_id,created_by,page_count,original_sha256)
 values(render_id,p_note_id,auth.uid(),p_page_count,p_sha256);
 insert into public.note_pages(render_id,note_id,page_number,object_path)
 select render_id,p_note_id,i,p_note_id::text || '/' || render_id::text || '/' || i::text || '.webp'
 from generate_series(1,p_page_count) i;
 return render_id;
end;
$$;
revoke all on function public.begin_note_render(uuid,integer,text) from public,anon;
grant execute on function public.begin_note_render(uuid,integer,text) to authenticated;
create function private.require_complete_render() returns trigger language plpgsql set search_path='' as $$
begin
 if new.status='published' and not exists(
  select 1 from public.note_renders r where r.id=new.active_render_id and r.note_id=new.id and r.state='ready'
  and (select count(*) from public.note_pages p where p.render_id=r.id and p.width>0 and p.height>0 and p.size_bytes>0)=r.page_count
 ) then raise check_violation using message='A verified complete render is required'; end if;
 return new;
end;
$$;
revoke all on function private.require_complete_render() from public;
create trigger notes_require_complete_render before insert or update on public.notes
 for each row execute function private.require_complete_render();
create function public.claim_media_change(p_note_id uuid,p_operation text) returns void
language plpgsql security invoker set search_path='' as $$
declare current_state text; locked timestamptz;
begin
 perform 1 from public.notes where id=p_note_id and status='draft' for update;
 if not found then raise check_violation using message='Draft required'; end if;
 select state,locked_at into current_state,locked from public.note_renders where note_id=p_note_id for update;
 if not found then return; end if;
 if p_operation='verify' and current_state='uploading' then
  update public.note_renders set state='verifying',locked_at=now() where note_id=p_note_id;
 elsif p_operation='reset' and (current_state in ('uploading','ready','deleting') or locked<now()-interval '5 minutes') then
  update public.note_renders set state='deleting',locked_at=now() where note_id=p_note_id;
 else raise check_violation using message='Media is busy'; end if;
end;
$$;
create function public.publish_verified_note(p_note_id uuid) returns void
language plpgsql security invoker set search_path='' as $$
declare active uuid;
begin
 perform 1 from public.notes where id=p_note_id and status='draft' for update;
 if not found then raise check_violation using message='Draft required'; end if;
 select id into active from public.note_renders where note_id=p_note_id and state='ready' for update;
 if active is null then raise check_violation using message='Ready render required'; end if;
 update public.notes set status='published',active_render_id=active where id=p_note_id;
end;
$$;
revoke all on function public.claim_media_change(uuid,text),public.publish_verified_note(uuid) from public,anon,authenticated;
grant execute on function public.claim_media_change(uuid,text),public.publish_verified_note(uuid) to service_role;
create or replace function public.create_note_draft(p_subject_id uuid,p_title text,p_description text default '')
returns uuid language plpgsql security invoker set search_path='' as $$
declare note_id uuid:=gen_random_uuid();
begin
 if not private.is_staff() then raise insufficient_privilege using message='Staff membership required'; end if;
 insert into public.notes(id,subject_id,contributor_id,title,description)
 values(note_id,p_subject_id,auth.uid(),p_title,p_description);
 insert into public.note_files(note_id,object_path) values(note_id,note_id::text || '/document.pdf');
 return note_id;
end;
$$;
commit;
