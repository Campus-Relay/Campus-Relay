begin;
create function public.relay_campus_active_guides(campus uuid) returns bigint
language sql stable security definer set search_path='' as $$
  select count(*) from public.profiles p
  join public.universities u on u.id=p.university_id and u.archived_at is null
  join public.user_roles r on r.user_id=p.id and r.role='guide'
  join public.user_preferences prefs on prefs.user_id=p.id
  where u.id=campus and prefs.available and prefs.match_notifications
    and prefs.deletion_requested_at is null and prefs.active_at >= now()-interval '30 days'
    and not exists (select 1 from relay_internal.restrictions x where x.user_id=p.id);
$$;
revoke execute on function public.relay_campus_active_guides(uuid) from public;
grant execute on function public.relay_campus_active_guides(uuid) to anon, authenticated;
commit;
