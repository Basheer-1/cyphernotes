-- Synthetic negative authorization tests for migrated local Postgres.
-- Can also run read-only in a privileged hosted SQL editor. No user data updates.
begin read only;
select set_config('request.jwt.claim.sub','99999999-9999-4999-8999-999999999999',true);
select set_config('request.jwt.claims','{"session_id":"99999999-9999-4999-8999-999999999998"}',true);
set local role authenticated;

do $audit$
declare
  s jsonb;
begin
  -- Never let a successful RPC call be mistaken for an expected denial.
  -- The distinct ZX001 sentinel must propagate; only actual authorization
  -- rejections are acceptable, not arbitrary unexpected SQL exceptions.
  begin
    perform public.admin_updates_editor_list();
    raise exception 'Authorization regression: editor directory accessible'
      using errcode='ZX001';
  exception
    when insufficient_privilege then null;
    when raise_exception then
      if sqlerrm !~* '(admin|permission|access|authorized|forbidden|denied)' then raise; end if;
  end;

  begin
    perform public.admin_student_recovery_queue();
    raise exception 'Authorization regression: recovery queue accessible'
      using errcode='ZX001';
  exception
    when insufficient_privilege then null;
    when raise_exception then
      if sqlerrm !~* '(admin|permission|access|authorized|forbidden|denied)' then raise; end if;
  end;

  begin
    perform public.admin_student_status('audit-nonexistent-student');
    raise exception 'Authorization regression: student status accessible'
      using errcode='ZX001';
  exception
    when insufficient_privilege then null;
    when raise_exception then
      if sqlerrm !~* '(admin|permission|access|authorized|forbidden|denied)' then raise; end if;
  end;

  begin
    perform public.contributor_admin_list();
    raise exception 'Authorization regression: contributor approval queue accessible'
      using errcode='ZX001';
  exception
    when insufficient_privilege then null;
    when raise_exception then
      if sqlerrm !~* '(admin|permission|access|authorized|forbidden|denied)' then raise; end if;
  end;

  begin
    perform public.forum_admin_queue();
    raise exception 'Authorization regression: forum moderation queue accessible'
      using errcode='ZX001';
  exception
    when insufficient_privilege then null;
    when raise_exception then
      if sqlerrm !~* '(admin|permission|access|authorized|forbidden|denied)' then raise; end if;
  end;

  begin
    perform public.admin_support_dashboard();
    raise exception 'Authorization regression: payment review queue accessible'
      using errcode='ZX001';
  exception
    when insufficient_privilege then null;
    when raise_exception then
      if sqlerrm !~* '(admin|permission|access|authorized|forbidden|denied)' then raise; end if;
  end;

  s := public.contributor_upload_scope();
  assert coalesce((s->>'eligible')::boolean,false) is false,
    'Non-contributor unexpectedly allowed to upload notes';

  -- The forum status endpoint is itself restricted to a valid member.
  begin
    perform public.forum_status();
    raise exception 'Authorization regression: unknown account accessed forum status'
      using errcode='ZX001';
  exception
    when insufficient_privilege then null;
    when raise_exception then
      if sqlerrm !~* '(admin|permission|access|authorized|forbidden|denied)' then raise; end if;
  end;
end $audit$;

reset role;
rollback;
