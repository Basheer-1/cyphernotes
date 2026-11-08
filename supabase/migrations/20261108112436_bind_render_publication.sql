begin;
-- A stale review request must never publish a replacement conversion.
create function public.publish_verified_note(p_note_id uuid,p_render_id uuid) returns void
language plpgsql security invoker set search_path='' as $$
declare active uuid;
begin
 perform 1 from public.notes where id=p_note_id and status='draft' for update;
 if not found then raise check_violation using message='Draft required'; end if;
 select id into active from public.note_renders where id=p_render_id and note_id=p_note_id and state='ready' for update;
 if active is null then raise check_violation using message='Reviewed render changed'; end if;
 update public.notes set status='published',active_render_id=active where id=p_note_id;
end;
$$;
revoke all on function public.publish_verified_note(uuid,uuid) from public,anon,authenticated;
grant execute on function public.publish_verified_note(uuid,uuid) to service_role;
revoke execute on function public.publish_verified_note(uuid) from service_role;
commit;
