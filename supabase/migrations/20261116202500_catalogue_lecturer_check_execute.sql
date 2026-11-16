-- Catalogue constraint function is used by authenticated admin INSERT/UPDATE.
-- The function is immutable/read-only; RLS on subjects and is_admin() still
-- prevent ordinary authenticated students from writing catalogue rows.
begin;
grant execute on function private.unique_lecturer_array(text[]) to authenticated;
commit;