begin;
create unique index reports_one_open_target_per_member
  on public.reports (reporter_id,question_id,answer_id) nulls not distinct
  where resolved_at is null and reporter_id is not null;

do $$
begin
  if exists (select 1 from pg_publication where pubname='supabase_realtime') and
     not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='questions') then
    alter publication supabase_realtime add table public.questions;
  end if;
end $$;
commit;
