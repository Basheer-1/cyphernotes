-- Public, consent-limited, server-paginated student supporter directory.
begin;
create function private.support_student_directory(
 p_query text default '', p_department text default '',
 p_page integer default 1, p_size integer default 20
) returns jsonb language sql stable security definer set search_path='' as $fn$
with safe as (
 select left(btrim(coalesce(p_query,'')),100) as q,
        left(btrim(coalesce(p_department,'')),120) as dep,
        greatest(1,least(coalesce(p_page,1),10000)) as page,
        greatest(1,least(coalesce(p_size,20),30)) as size
), consenting as (
 select distinct on(c.user_id)
   c.user_id,d.student_name as name,d.department,
   c.reviewed_at as last_supported
 from private.support_claims c
 join private.approved_students d on d.auth_user_id=c.user_id
 where c.status='verified' and c.public_name
   and c.user_id is not null
   and d.verification_status='verified' and d.account_status='active'
 order by c.user_id,c.reviewed_at desc nulls last,c.id desc
), matching as (
 select c.* from consenting c cross join safe s
 where (s.q='' or c.name ilike '%'||replace(replace(replace(s.q,'\\','\\\\'),'%','\\%'),'_','\\_')||'%' escape '\\')
 and (s.dep='' or c.department=s.dep)
), items as (
 select name,department,last_supported
 from matching order by last_supported desc nulls last,name,user_id
 limit (select size from safe)
 offset (select (page-1)*size from safe)
)
select jsonb_build_object(
 'total',(select count(*) from matching),
 'page',(select page from safe),
 'size',(select size from safe),
 'items',coalesce((select jsonb_agg(x) from (
   select name,department from items order by last_supported desc nulls last,name
 ) x),'[]'::jsonb),
 'departments',coalesce((select jsonb_agg(department order by department) from (
   select distinct department from consenting where department is not null and department<>''
 ) d),'[]'::jsonb)
);
$fn$;
revoke all on function private.support_student_directory(text,text,integer,integer) from public;
grant execute on function private.support_student_directory(text,text,integer,integer) to anon,authenticated;
create function public.support_student_directory(
 p_query text default '', p_department text default '',
 p_page integer default 1, p_size integer default 20
) returns jsonb language sql stable security invoker set search_path='' as $fn$
 select private.support_student_directory(p_query,p_department,p_page,p_size);
$fn$;
revoke all on function public.support_student_directory(text,text,integer,integer) from public;
grant execute on function public.support_student_directory(text,text,integer,integer) to anon,authenticated;
commit;