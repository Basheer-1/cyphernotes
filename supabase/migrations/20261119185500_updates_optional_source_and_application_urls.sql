-- Editorial provenance and application links are independent optional HTTPS URLs.
-- Preserve existing source labels, links, drafts, and published articles.
begin;
alter table public.university_updates
  add column if not exists application_url text;

alter table public.university_updates
  add constraint university_updates_application_url_check
  check (
    application_url is null or
    (length(application_url) <= 1500 and application_url ~ '^https://[^[:space:]<>"]+$')
  );

-- Existing university-website entries may now omit their source URL;
-- when a website URL exists, it must still point to the official SMIU domain.
alter table public.university_updates drop constraint if exists university_website_source;
alter table public.university_updates add constraint university_website_source
  check (
    source_type <> 'university_website' or
    source_url is null or
    source_url ~* '^https://([a-z0-9-]+[.])*smiu[.]edu[.]pk(/|$|[?#])'
  );
commit;
