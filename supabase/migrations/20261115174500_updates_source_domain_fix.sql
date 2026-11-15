-- Correct the university website hostname check using regex character classes
-- (avoids ambiguity in PostgreSQL backslash string escaping).
begin;
alter table public.university_updates drop constraint university_website_source;
alter table public.university_updates add constraint university_website_source
  check (source_type <> 'university_website' or (
    source_url is not null and
    source_url ~* '^https://([a-z0-9-]+[.])*smiu[.]edu[.]pk(/|$|[?#])'
  ));
commit;
