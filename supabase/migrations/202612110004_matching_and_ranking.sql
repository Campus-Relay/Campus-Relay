begin;

create function relay_internal.badge_weight(member_id uuid) returns integer
language sql stable security invoker set search_path='' as $$
  select coalesce(sum(case badge when 'verified_student' then 10 when 'senior_guide' then 13
    when 'top_contributor' then 7 when 'founding_guide' then 4 else 0 end),0)::integer
  from public.profile_badges where user_id=member_id;
$$;

create or replace function relay_internal.match_guides(target uuid) returns void language plpgsql set search_path='' as $$
declare q public.questions; slots integer;
begin
  select * into q from public.questions where id=target and moderation_status='approved' and hidden_at is null and deleted_at is null;
  if not found then return; end if;
  select 3-count(*) into slots from public.notifications where question_id=target and kind='matched_question';
  if slots<=0 then return; end if;

  insert into public.notifications(recipient_id,question_id,kind)
  select candidate.user_id,target,'matched_question'
  from (
    select p.id user_id,
      case when q.university_id is not null and p.university_id=q.university_id then 32 else 0 end +
      case when exists(select 1 from public.expertise e join public.question_topics t on t.topic_slug=e.topic_slug
        where e.user_id=p.id and t.question_id=target) then 20 else 0 end +
      least(22,coalesce(activity.topic_helpful,0)*22.0/30) +
      coalesce(activity.speed,0) +
      coalesce(followups.score,0) +
      least(8,relay_internal.badge_weight(p.id)*8.0/34) +
      case when nullif(lower(q.language),'')=lower(prefs.language) then 2 else 0 end as score,
      (q.university_id is not null and p.university_id=q.university_id)
        or exists(select 1 from public.expertise e join public.question_topics t on t.topic_slug=e.topic_slug
          where e.user_id=p.id and t.question_id=target)
        or coalesce(activity.topic_helpful,0)>0 as relevant
    from public.user_roles r
    join public.profiles p on p.id=r.user_id
    join public.user_preferences prefs on prefs.user_id=p.id
    left join lateral (
      select sum(recent.helpful_count) filter (where recent.same_topic) as topic_helpful,
        8*avg(greatest(0,1-recent.reply_seconds/259200.0)) as speed
      from (
        select a.helpful_count, greatest(0,extract(epoch from a.created_at-prev.created_at)) reply_seconds,
          exists(select 1 from public.question_topics prev_topic join public.question_topics new_topic
            on new_topic.topic_slug=prev_topic.topic_slug
            where prev_topic.question_id=prev.id and new_topic.question_id=target) as same_topic
        from public.answers a join public.questions prev on prev.id=a.question_id
        where a.author_id=p.id and prev.author_id is distinct from p.id and prev.id<>target
          and a.moderation_status='approved' and a.hidden_at is null and a.deleted_at is null
          and prev.moderation_status='approved' and prev.hidden_at is null and prev.deleted_at is null
          and a.created_at>=now()-interval '90 days'
        order by a.created_at desc,a.id limit 50
      ) recent
    ) activity on true
    left join lateral (
      select 8*avg(case when exists(select 1 from public.answers reply where reply.author_id=p.id
        and reply.question_id=n.question_id and reply.created_at>=n.created_at and reply.created_at<=n.created_at+interval '72 hours'
        and reply.moderation_status='approved' and reply.hidden_at is null and reply.deleted_at is null) then 1 else 0 end) score
      from public.notifications n join public.questions prev on prev.id=n.question_id
      where n.recipient_id=p.id and n.kind='matched_question' and n.question_id<>target
        and n.created_at between now()-interval '90 days' and now()-interval '72 hours'
        and prev.moderation_status='approved' and prev.hidden_at is null and prev.deleted_at is null
    ) followups on true
    where r.role='guide' and prefs.available and prefs.match_notifications and prefs.deletion_requested_at is null
      and p.id is distinct from q.author_id
      and not exists(select 1 from relay_internal.restrictions x where x.user_id=p.id)
      and not exists(select 1 from relay_internal.blocks b where
        (b.user_id=p.id and b.blocked_id=q.author_id) or (b.blocked_id=p.id and b.user_id=q.author_id))
      and not exists(select 1 from public.notifications n where n.recipient_id=p.id and n.question_id=target and n.kind='matched_question')
      and (select count(*) from public.notifications n where n.recipient_id=p.id and n.kind='matched_question'
        and n.created_at>=now()-interval '24 hours')<5
  ) candidate
  where candidate.relevant and candidate.score>=20
  order by candidate.score desc,candidate.user_id limit slots
  on conflict do nothing;
end $$;

create or replace function public.relay_accept(target uuid, answer_value uuid) returns void
language plpgsql security definer set search_path='' as $$
declare actor_id uuid := relay_internal.actor(); question_author uuid;
begin
  perform relay_internal.rate(actor_id,'accept',20,interval '1 hour');
  select author_id into question_author from public.questions where id=target and moderation_status='approved'
    and hidden_at is null and deleted_at is null for update;
  if not found or (question_author is distinct from actor_id and not public.relay_is_admin()) then
    raise exception 'Only the question author or an administrator can accept an answer' using errcode='42501';
  end if;
  perform relay_internal.accept(target,answer_value);
  if question_author is distinct from actor_id then
    insert into public.moderation_log(moderator_id,action,target_id,reason)
      values(actor_id,case when answer_value is null then 'answer_unaccepted' else 'answer_accepted' end,
        coalesce(answer_value,target),'Administrator resolution');
  end if;
end $$;

create function public.relay_ranked_answers(target uuid, order_value text, page_value integer)
returns setof public.answers language sql stable security invoker set search_path='' as $$
  select a.*
  from public.answers a join public.questions q on q.id=a.question_id
  left join lateral (
    select coalesce(sum(case b.badge when 'verified_student' then 10 when 'senior_guide' then 13
      when 'top_contributor' then 7 when 'founding_guide' then 4 else 0 end),0) weight
    from public.profile_badges b where b.user_id=a.author_id
  ) badges on true
  left join public.reviews review on review.answer_id=a.id and review.result='verified'
    and review.invalidated_at is null and review.due_at>now()
  where q.id=target and q.moderation_status='approved' and q.hidden_at is null and q.deleted_at is null
    and a.moderation_status='approved' and a.hidden_at is null and a.deleted_at is null
  order by (a.id is not distinct from q.accepted_answer_id) desc,
    case when order_value='newest' then a.created_at end desc nulls last,
    case when order_value is distinct from 'newest' then
      20*ln(1+greatest(0,a.helpful_count)::numeric) + badges.weight + case when review.answer_id is not null then 12 else 0 end
    end desc nulls last,
    a.created_at asc,a.id
  limit 21 offset greatest(0,least(coalesce(page_value,0),1000))*20;
$$;
revoke execute on function relay_internal.badge_weight(uuid) from public, anon, authenticated;
revoke execute on function public.relay_ranked_answers(uuid,text,integer) from public, anon, authenticated;
grant execute on function public.relay_ranked_answers(uuid,text,integer) to anon, authenticated;

commit;
