begin;

create table public.university_ai_reports (
  university_id uuid primary key references public.universities(id) on delete cascade,
  overview text check (overview is null or length(overview) between 35 and 320),
  report jsonb check (report is null or (jsonb_typeof(report)='object' and pg_column_size(report) <= 10000)),
  updated_at timestamptz,
  last_attempt_at timestamptz,
  generation_token uuid,
  check ((overview is null) = (report is null) and (report is null) = (updated_at is null))
);

revoke all on public.university_ai_reports from public, anon, authenticated;
grant select (university_id,overview,report,updated_at,last_attempt_at) on public.university_ai_reports to anon, authenticated;
alter table public.university_ai_reports enable row level security;
create policy university_reports_visible on public.university_ai_reports for select to anon, authenticated
using (exists (select 1 from public.universities u where u.id=university_id and u.archived_at is null));

-- A lease serializes refreshes. Automatic generation is attempted once per campus;
-- a moderator can retry a failed or interrupted generation.
create function public.relay_claim_university_report(target uuid, refresh boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare token uuid;
begin
  insert into public.university_ai_reports as existing (university_id,generation_token,last_attempt_at)
    select id,gen_random_uuid(),now() from public.universities where id=target and archived_at is null
  on conflict (university_id) do update set generation_token=excluded.generation_token,last_attempt_at=excluded.last_attempt_at
    where refresh and (existing.generation_token is null or existing.last_attempt_at < now()-interval '3 minutes')
  returning generation_token into token;
  return token;
end $$;

create function public.relay_finish_university_report(target uuid, token uuid, overview_value text, report_value jsonb) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  update public.university_ai_reports
    set generation_token=null,
        overview=coalesce(overview_value,overview),
        report=coalesce(report_value,report),
        updated_at=case when report_value is null then updated_at else now() end
  where university_id=target and generation_token=token
    and ((overview_value is null and report_value is null) or exists (
      select 1 from public.universities u where u.id=target and u.archived_at is null
    ));
  return found;
end $$;
revoke execute on function public.relay_claim_university_report(uuid,boolean), public.relay_finish_university_report(uuid,uuid,text,jsonb) from public, anon, authenticated;
do $$ begin
  if exists(select 1 from pg_roles where rolname='service_role') then
    grant execute on function public.relay_claim_university_report(uuid,boolean), public.relay_finish_university_report(uuid,uuid,text,jsonb) to service_role;
  end if;
end $$;

commit;
