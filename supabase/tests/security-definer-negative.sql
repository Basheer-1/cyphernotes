-- Read-only role guard smoke tests against a migrated Supabase project.
-- No real student identity, data mutation, or production fixture required.
-- Run with a privileged SQL console; all changes to session role/JWT are rolled back.
begin read only;
select set_config('request.jwt.claim.sub','99999999-9999-4999-8999-999999999999',true);
set local role authenticated;
do $audit$
begin
  begin
    perform public.admin_updates_editor_list();
    raise exception 'Authorization regression: editor directory accessible' using errcode='ZX001';
  exception when insufficient_privilege or raise_exception then null;
  end;
  begin
    perform public.admin_student_recovery_queue();
    raise exception 'Authorization regression: recovery queue accessible' using errcode='ZX001';
  exception when insufficient_privilege or raise_exception then null;
  end;
  begin
    perform public.admin_student_status('audit-nonexistent-student');
    raise exception 'Authorization regression: student status accessible' using errcode='ZX001';
  exception when insufficient_privilege or raise_exception then null;
  end;
end
$audit$;
rollback;
