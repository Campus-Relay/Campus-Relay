begin;

-- All Guide matching paths share the same eligibility and ranking rules.

create or replace function public.relay_system_match_candidates(
  target uuid,
  max_slots integer default 3,
  allow_escalation boolean default false
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  q public.questions;
  campus_name text;
  already_notified integer;
  total_cap integer := case when allow_escalation then 5 else 3 end;
  slots integer;
  candidates_json jsonb;
begin
  select * into q from public.questions
  where id = target and moderation_status = 'approved' and hidden_at is null and deleted_at is null
    and not editorial and status = 'open' and answer_count = 0
    and (expires_at is null or expires_at > now());
  if not found then return null; end if;

  select count(*) into already_notified from public.notifications
  where question_id = target and kind = 'matched_question';

  slots := least(greatest(0, coalesce(max_slots, 3)), total_cap - already_notified);
  if slots <= 0 then
    return jsonb_build_object('slots', 0, 'candidates', '[]'::jsonb);
  end if;

  select name into campus_name from public.universities where id = q.university_id;

  select coalesce(jsonb_agg(row_to_json(c)), '[]'::jsonb) into candidates_json
  from (
    select
      candidate.user_id,
      candidate.display_name,
      candidate.bio,
      candidate.university_name,
      candidate.expertise_topics,
      candidate.topic_helpful,
      candidate.accepted_count,
      candidate.verified_count,
      candidate.rejected_count,
      candidate.avg_reply_hours,
      candidate.followup_rate,
      candidate.badges,
      round(candidate.score::numeric, 2) as sql_score
    from (
      select
        p.id as user_id,
        p.display_name,
        left(coalesce(p.bio, ''), 260) as bio,
        u_uni.name as university_name,
        coalesce((
          select array_agg(t.name order by t.name)
          from public.expertise e join public.topics t on t.slug = e.topic_slug
          where e.user_id = p.id
        ), '{}') as expertise_topics,
        coalesce(activity.topic_helpful, 0) as topic_helpful,
        coalesce(activity.accepted_count, 0) as accepted_count,
        coalesce(activity.verified_count, 0) as verified_count,
        coalesce(activity.rejected_count, 0) as rejected_count,
        activity.avg_reply_hours,
        followups.followup_rate,
        coalesce((select array_agg(b.badge order by b.badge) from public.profile_badges b where b.user_id = p.id), '{}') as badges,
        (
          case when q.university_id is not null and p.university_id = q.university_id then 28 else 0 end
          + case when exists (
              select 1 from public.expertise e
              join public.question_topics t on t.topic_slug = e.topic_slug
              where e.user_id = p.id and t.question_id = target
            ) then 18 else 0 end
          + least(18, coalesce(activity.topic_helpful, 0) * 18.0 / 25)
          + least(14, coalesce(activity.accepted_count, 0) * 4.0 + coalesce(activity.accept_rate, 0) * 6.0)
          + least(6, coalesce(activity.verified_count, 0) * 3.0)
          - least(24, coalesce(activity.rejected_count, 0) * 12.0)
          + coalesce(activity.speed, 0)
          + coalesce(followups.score, 0)
          + case when prefs.active_at >= now() - interval '7 days' then 4 else 0 end
          + least(6, relay_internal.badge_weight(p.id) * 6.0 / 34)
          + case when nullif(lower(q.language), '') = lower(prefs.language) then 2 else 0 end
        ) as score,
        (
          (q.university_id is not null and p.university_id = q.university_id)
          or exists (
            select 1 from public.expertise e
            join public.question_topics t on t.topic_slug = e.topic_slug
            where e.user_id = p.id and t.question_id = target
          )
          or coalesce(activity.topic_helpful, 0) > 0
        ) as relevant
      from public.user_roles r
      join auth.users u on u.id = r.user_id and u.email_confirmed_at is not null
      join public.profiles p on p.id = r.user_id
      join public.user_preferences prefs on prefs.user_id = p.id
      left join public.universities u_uni on u_uni.id = p.university_id
      left join lateral (
        select
          sum(recent.helpful_count) filter (where recent.same_topic and recent.visible) as topic_helpful,
          count(*) filter (where recent.is_accepted and recent.visible) as accepted_count,
          case
            when count(*) filter (where recent.visible) > 0
            then (count(*) filter (where recent.is_accepted and recent.visible))::numeric
                 / (count(*) filter (where recent.visible))::numeric
            else 0
          end as accept_rate,
          count(*) filter (where recent.is_verified and recent.visible) as verified_count,
          count(*) filter (where recent.is_rejected) as rejected_count,
          round((avg(recent.reply_seconds) filter (where recent.visible) / 3600.0)::numeric, 1) as avg_reply_hours,
          coalesce(
            10 * avg(greatest(0, 1 - recent.reply_seconds / 259200.0)) filter (where recent.visible),
            0
          ) as speed
        from (
          select
            a.helpful_count,
            (a.moderation_status = 'approved' and a.hidden_at is null and a.deleted_at is null) as visible,
            (a.moderation_status = 'rejected' or a.hidden_at is not null) as is_rejected,
            (prev.accepted_answer_id = a.id) as is_accepted,
            exists (
              select 1 from public.reviews rv
              where rv.answer_id = a.id and rv.result = 'verified'
                and rv.invalidated_at is null and rv.due_at > now()
            ) as is_verified,
            greatest(0, extract(epoch from a.created_at - prev.created_at)) as reply_seconds,
            exists (
              select 1 from public.question_topics prev_topic
              join public.question_topics new_topic on new_topic.topic_slug = prev_topic.topic_slug
              where prev_topic.question_id = prev.id and new_topic.question_id = target
            ) as same_topic
          from public.answers a
          join public.questions prev on prev.id = a.question_id
          where a.author_id = p.id
            and prev.author_id is distinct from p.id
            and prev.id <> target
            and prev.moderation_status = 'approved'
            and prev.hidden_at is null
            and prev.deleted_at is null
            and a.created_at >= now() - interval '180 days'
          order by a.created_at desc, a.id
          limit 50
        ) recent
      ) activity on true
      left join lateral (
        select
          round(avg(
            case when exists (
              select 1 from public.answers reply
              where reply.author_id = p.id
                and reply.question_id = n.question_id
                and reply.created_at >= n.created_at
                and reply.created_at <= n.created_at + interval '48 hours'
                and reply.moderation_status = 'approved'
                and reply.hidden_at is null
                and reply.deleted_at is null
            ) then 100.0 else 0.0 end
          )::numeric, 0) as followup_rate,
          10 * avg(
            case when exists (
              select 1 from public.answers reply
              where reply.author_id = p.id
                and reply.question_id = n.question_id
                and reply.created_at >= n.created_at
                and reply.created_at <= n.created_at + interval '48 hours'
                and reply.moderation_status = 'approved'
                and reply.hidden_at is null
                and reply.deleted_at is null
            ) then 1 else 0 end
          ) as score
        from public.notifications n
        join public.questions prev on prev.id = n.question_id
        where n.recipient_id = p.id
          and n.kind = 'matched_question'
          and n.question_id <> target
          and n.created_at between now() - interval '90 days' and now() - interval '48 hours'
          and prev.moderation_status = 'approved'
          and prev.hidden_at is null
          and prev.deleted_at is null
      ) followups on true
      where r.role = 'guide'
        and prefs.available
        and prefs.match_notifications
        and prefs.deletion_requested_at is null
        and p.id is distinct from q.author_id
        and not exists (select 1 from relay_internal.restrictions x where x.user_id = p.id)
        and not exists (
          select 1 from relay_internal.blocks b
          where (b.user_id = p.id and b.blocked_id = q.author_id)
             or (b.blocked_id = p.id and b.user_id = q.author_id)
        )
        and not exists (
          select 1 from public.notifications n
          where n.recipient_id = p.id and n.question_id = target and n.kind = 'matched_question'
        )
        and (
          select count(*) from public.notifications n
          where n.recipient_id = p.id
            and n.kind = 'matched_question'
            and n.created_at >= now() - interval '24 hours'
        ) < 5
    ) candidate
    where candidate.relevant
      and not (candidate.rejected_count >= 2 and candidate.accepted_count = 0)
    order by candidate.score desc, candidate.user_id
    limit 10
  ) c;

  return jsonb_build_object(
    'slots', slots,
    'question', jsonb_build_object(
      'id', q.id,
      'slug', q.slug,
      'title', q.title,
      'body', left(q.body, 1500),
      'primary_topic', q.primary_topic,
      'university_name', campus_name,
      'language', q.language
    ),
    'candidates', candidates_json
  );
end $$;

create or replace function public.relay_system_notify_guides(
  target uuid,
  guide_ids uuid[],
  notice_kind text default 'matched_question',
  allow_escalation boolean default false
) returns table(user_id uuid, email text, display_name text)
language plpgsql security definer set search_path = '' as $$
declare
  q public.questions;
  already_notified integer;
  total_cap integer := case when allow_escalation then 5 else 3 end;
  max_insert integer;
begin
  if notice_kind is null or notice_kind not in ('matched_question', 'match_followup') then
    raise exception 'Invalid notification kind';
  end if;

  select * into q from public.questions
  where id = target and moderation_status = 'approved' and hidden_at is null and deleted_at is null
    and not editorial and status = 'open' and answer_count = 0
    and (expires_at is null or expires_at > now()) for update;
  if not found then return; end if;

  if notice_kind = 'matched_question' then
    select count(*) into already_notified from public.notifications
    where question_id = target and kind = 'matched_question';
    max_insert := greatest(0, total_cap - already_notified);
  else
    max_insert := 5;
  end if;

  if max_insert <= 0 then return; end if;

  return query
  with eligible as (
    select p.id as recipient_id
    from (select gid, min(ord) as ord from unnest(coalesce(guide_ids, '{}')) with ordinality u(gid, ord) group by gid) requested
    join public.user_roles r on r.user_id = requested.gid and r.role = 'guide'
    join auth.users u on u.id = r.user_id and u.email_confirmed_at is not null
    join public.profiles p on p.id = r.user_id
    join public.user_preferences prefs on prefs.user_id = p.id
    where prefs.available
      and prefs.match_notifications
      and prefs.deletion_requested_at is null
      and p.id is distinct from q.author_id
      and not exists (select 1 from relay_internal.restrictions x where x.user_id = p.id)
      and not exists (
        select 1 from relay_internal.blocks b
        where (b.user_id = p.id and b.blocked_id = q.author_id)
           or (b.blocked_id = p.id and b.user_id = q.author_id)
      )
      and not exists (
        select 1 from public.notifications existing
        where existing.question_id = target and existing.recipient_id = p.id and existing.kind = notice_kind
      )
      and (notice_kind <> 'match_followup' or exists (
        select 1 from public.notifications prior
        where prior.question_id = target and prior.recipient_id = p.id and prior.kind = 'matched_question'
      ))
      and (
        notice_kind = 'match_followup'
        or (
          select count(*) from public.notifications n
          where n.recipient_id = p.id
            and n.kind = 'matched_question'
            and n.created_at >= now() - interval '24 hours'
        ) < 5
      )
    order by requested.ord
    limit max_insert
  ),
  inserted as (
    insert into public.notifications (recipient_id, question_id, kind)
    select eligible.recipient_id, target, notice_kind
    from eligible
    on conflict (recipient_id, question_id, kind) do nothing
    returning notifications.recipient_id
  )
  select u.id as user_id, u.email::text, p.display_name
  from inserted
  join auth.users u on u.id = inserted.recipient_id
  join public.profiles p on p.id = inserted.recipient_id;
end $$;

create or replace function public.relay_system_pending_followups()
returns table(
  question_id uuid,
  slug text,
  title text,
  primary_topic text,
  university_name text,
  created_at timestamptz,
  needs_escalation boolean,
  remind_guides jsonb
)
language sql stable security definer set search_path = '' as $$
  select
    q.id as question_id,
    q.slug,
    q.title,
    q.primary_topic,
    uni.name as university_name,
    q.created_at,
    (
      q.created_at <= now() - interval '12 hours'
      and (
        select count(*) from public.notifications n
        where n.question_id = q.id and n.kind = 'matched_question'
      ) < 5
    ) as needs_escalation,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', p.id,
        'display_name', p.display_name
      ))
      from public.notifications n
      join public.profiles p on p.id = n.recipient_id
      join public.user_preferences prefs on prefs.user_id = p.id
      join public.user_roles r on r.user_id = p.id and r.role = 'guide'
      join auth.users u on u.id = p.id and u.email_confirmed_at is not null
      where n.question_id = q.id
        and n.kind = 'matched_question'
        and n.created_at <= now() - interval '6 hours'
        and prefs.available
        and prefs.match_notifications
        and prefs.deletion_requested_at is null
        and not exists (select 1 from relay_internal.restrictions x where x.user_id = p.id)
        and not exists (
          select 1 from public.answers a
          where a.question_id = q.id and a.author_id = p.id and a.deleted_at is null
        )
        and not exists (
          select 1 from public.notifications f
          where f.question_id = q.id and f.recipient_id = p.id and f.kind = 'match_followup'
        )
    ), '[]'::jsonb) as remind_guides
  from public.questions q
  left join public.universities uni on uni.id = q.university_id
  where q.moderation_status = 'approved'
    and q.hidden_at is null
    and q.deleted_at is null
    and not q.editorial
    and q.status = 'open'
    and q.answer_count = 0
    and (q.expires_at is null or q.expires_at > now() + interval '2 hours')
    and q.created_at between now() - interval '72 hours' and now() - interval '6 hours'
  order by q.created_at asc
  limit 25;
$$;

create or replace function relay_internal.match_guides(target uuid) returns void
language plpgsql set search_path = '' as $$
declare
  candidate_list jsonb := public.relay_system_match_candidates(target, 3, false);
  guide_ids uuid[];
begin
  select array_agg((entry->>'user_id')::uuid order by position) into guide_ids
  from jsonb_array_elements(candidate_list->'candidates') with ordinality as matched(entry, position)
  where position <= coalesce((candidate_list->>'slots')::integer, 0);
  if cardinality(guide_ids) > 0 then
    perform public.relay_system_notify_guides(target, guide_ids, 'matched_question', false);
  end if;
end $$;

-- Anonymous submissions follow the same pre-publication check as member submissions.

create or replace function public.relay_create_anonymous_question(
  title_value text, body_value text, topic_value text, university_value uuid,
  extra_topics text[], language_value text, fingerprint_value text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid := gen_random_uuid();
  q public.questions;
  expired record;
  rate_hits integer;
  hourly integer;
begin
  if fingerprint_value is null or fingerprint_value !~ '^[a-f0-9]{64}$' then
    raise exception 'Could not post your question. Try again' using errcode = '42501';
  end if;
  if char_length(btrim(title_value)) not between 12 and 150 or char_length(btrim(body_value)) not between 30 and 5000 then
    raise exception 'Provide a title of 12-150 characters and a description of 30-5000 characters';
  end if;
  if topic_value is null or not exists (select 1 from public.topics where slug = topic_value) then
    raise exception 'Select a valid topic';
  end if;
  if university_value is not null and not exists (
    select 1 from public.universities where id = university_value and archived_at is null
  ) then raise exception 'Select a valid university'; end if;
  if cardinality(extra_topics) > 4 or exists (
    select 1 from unnest(extra_topics) t where not exists (select 1 from public.topics where slug = t)
  ) then raise exception 'Select valid topics'; end if;
  if char_length(coalesce(language_value, '')) > 20 then raise exception 'Provide a shorter language name'; end if;

  insert into relay_internal.anonymous_rates (fingerprint, window_start, hits)
  values (fingerprint_value, date_bin(interval '1 hour', now(), '2020-01-01 00:00:00+00'), 1)
  on conflict (fingerprint, window_start) do update set hits = anonymous_rates.hits + 1
  returning anonymous_rates.hits into rate_hits;
  if rate_hits > 2 then raise exception 'Rate limit reached. Try again later' using errcode = 'P0001'; end if;
  select count(*) into hourly from public.questions where anonymous and created_at >= now() - interval '1 hour';
  if hourly >= 100 then raise exception 'Rate limit reached. Try again later' using errcode = 'P0001'; end if;

  for expired in
    select id, accepted_answer_id from public.questions
    where anonymous and expires_at <= now() order by id for update
  loop
    if expired.accepted_answer_id is not null then perform relay_internal.accept(expired.id, null); end if;
    delete from public.questions where id = expired.id;
  end loop;

  insert into public.questions (id, title, slug, body, university_id, primary_topic, language,
    moderation_status, anonymous, expires_at)
  values (new_id, btrim(title_value),
    coalesce(nullif(trim(both '-' from left(regexp_replace(lower(btrim(title_value)), '[^a-z0-9]+', '-', 'g'), 65)), ''), 'question') || '-' || new_id,
    btrim(body_value), university_value, topic_value, nullif(btrim(language_value), ''),
    'pending', true, now() + interval '1 day')
  returning * into q;

  insert into public.question_topics (question_id, topic_slug)
    select q.id, topic from unnest(array[topic_value] || coalesce(extra_topics, '{}')) topic on conflict do nothing;
  return q.slug;
end $$;

-- A provider response can arrive after the member edits the original submission.
create function public.relay_system_apply_verdict(target uuid, item text, decision text, reason_value text, content jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  parent_id uuid;
  current_content jsonb;
  expected_sources jsonb;
begin
  if item='question' then
    parent_id := target;
  elsif item='answer' then
    select question_id into parent_id from public.answers where id=target;
  elsif item='comment' then
    select question_id into parent_id from public.comments where id=target;
  else
    return false;
  end if;
  perform 1 from public.questions
    where id=parent_id and deleted_at is null and hidden_at is null
      and (expires_at is null or expires_at>now()) for update;
  if not found then return false; end if;

  if item='question' then
    select jsonb_build_object('title',title,'body',body) into current_content
      from public.questions where id=target and moderation_status='pending';
  elsif item='answer' then
    select jsonb_build_object('body',a.body,'answer_type',a.answer_type,'sources',
      coalesce((select jsonb_agg(s.url order by s.url) from public.answer_sources s where s.answer_id=a.id),'[]'))
      into current_content from public.answers a
      where a.id=target and a.moderation_status='pending' and a.hidden_at is null and a.deleted_at is null;
    select coalesce(jsonb_agg(distinct url order by url),'[]') into expected_sources
      from jsonb_array_elements_text(content->'sources') u(url);
    content := content || jsonb_build_object('sources',expected_sources);
  else
    select jsonb_build_object('body',body) into current_content
      from public.comments where id=target and moderation_status='pending';
  end if;

  if current_content is null or current_content is distinct from content then return false; end if;
  return public.relay_system_moderate(target,item,decision,reason_value,true);
end $$;
revoke execute on function public.relay_system_apply_verdict(uuid,text,text,text,jsonb) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname='service_role') then
    grant execute on function public.relay_system_apply_verdict(uuid,text,text,text,jsonb) to service_role;
  end if;
end $$;

commit;
