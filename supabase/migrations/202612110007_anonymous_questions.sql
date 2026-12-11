begin;

-- Visitors can post one short-lived anonymous question. It carries no author and expires after a day.
alter table public.questions add column anonymous boolean not null default false;
alter table public.questions add column expires_at timestamptz;
alter table public.questions add constraint questions_anonymous_shape check (
  (not anonymous and expires_at is null) or (anonymous and expires_at is not null and author_id is null)
);
alter table public.questions add constraint questions_expiry_short check (
  expires_at is null or expires_at between created_at and created_at + interval '2 days'
);
create index questions_expiry on public.questions (expires_at) where anonymous and expires_at is not null;

create table relay_internal.anonymous_rates (
  fingerprint text not null check (fingerprint ~ '^[a-f0-9]{64}$'),
  window_start timestamptz not null,
  hits integer not null,
  primary key (fingerprint, window_start)
);
revoke all on relay_internal.anonymous_rates from public, anon, authenticated;

-- Expired questions and their children never appear in public reads, even before cleanup.
alter policy questions_visible on public.questions using (
  moderation_status = 'approved' and hidden_at is null and deleted_at is null
  and (expires_at is null or expires_at > now())
);
alter policy question_topics_visible on public.question_topics using (exists (
  select 1 from public.questions q where q.id = question_id and q.moderation_status = 'approved'
    and q.hidden_at is null and q.deleted_at is null and (q.expires_at is null or q.expires_at > now())
));
alter policy answers_visible on public.answers using (
  moderation_status = 'approved' and hidden_at is null and deleted_at is null and exists (
    select 1 from public.questions q where q.id = question_id and q.moderation_status = 'approved'
      and q.hidden_at is null and q.deleted_at is null and (q.expires_at is null or q.expires_at > now())
  )
);
alter policy answer_sources_visible on public.answer_sources using (exists (
  select 1 from public.answers a join public.questions q on q.id = a.question_id where a.id = answer_id
    and a.moderation_status = 'approved' and a.hidden_at is null and a.deleted_at is null
    and q.moderation_status = 'approved' and q.hidden_at is null and q.deleted_at is null
    and (q.expires_at is null or q.expires_at > now())
));
alter policy reviews_visible on public.reviews using (invalidated_at is null and exists (
  select 1 from public.answers a join public.questions q on q.id = a.question_id where a.id = answer_id
    and a.moderation_status = 'approved' and a.hidden_at is null and a.deleted_at is null
    and q.moderation_status = 'approved' and q.hidden_at is null and q.deleted_at is null
    and (q.expires_at is null or q.expires_at > now())
));
alter policy comments_visible on public.comments using (
  moderation_status = 'approved' and exists (
    select 1 from public.questions q where q.id = question_id and q.moderation_status = 'approved'
      and q.hidden_at is null and q.deleted_at is null and (q.expires_at is null or q.expires_at > now())
  ) and (answer_id is null or exists (
    select 1 from public.answers a where a.id = answer_id and a.moderation_status = 'approved'
      and a.hidden_at is null and a.deleted_at is null
  ))
);

create or replace function public.relay_create_anonymous_question(
  title_value text, body_value text, topic_value text, university_value uuid,
  extra_topics text[], language_value text, fingerprint_value text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid := gen_random_uuid();
  q public.questions;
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

  delete from public.questions where anonymous and expires_at <= now();

  insert into public.questions (id, title, slug, body, university_id, primary_topic, language,
    moderation_status, anonymous, expires_at)
  values (new_id, btrim(title_value),
    coalesce(nullif(trim(both '-' from left(regexp_replace(lower(btrim(title_value)), '[^a-z0-9]+', '-', 'g'), 65)), ''), 'question') || '-' || new_id,
    btrim(body_value), university_value, topic_value, nullif(btrim(language_value), ''),
    'approved', true, now() + interval '1 day')
  returning * into q;

  insert into public.question_topics (question_id, topic_slug)
    select q.id, topic from unnest(array[topic_value] || coalesce(extra_topics, '{}')) topic on conflict do nothing;
  update public.board_updates set version = version + 1 where id = 1;
  return q.slug;
end $$;

create or replace function public.relay_save_answer(target uuid, edit_id uuid, body_value text, type_value text, source_urls text[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := relay_internal.actor(); answer_id_value uuid; old_answer public.answers; old_sources text[]; current_question public.questions;
begin
  perform relay_internal.rate(actor_id,'answer',15,interval '1 hour');
  if cardinality(source_urls)>5 or exists (select 1 from unnest(source_urls) u where
    u is null or u !~ '^https?://[^[:space:]/?#]+' or u ~ '[[:space:][:cntrl:]\\]' or char_length(u)>2048) then
    raise exception 'Provide up to five valid HTTP or HTTPS source links';
  end if;
  select * into current_question from public.questions where id=target and moderation_status='approved'
    and hidden_at is null and deleted_at is null for update;
  if not found or (current_question.expires_at is not null and current_question.expires_at<=now()) then
    raise exception 'Question unavailable';
  end if;
  if current_question.anonymous then raise exception 'This anonymous question cannot receive answers'; end if;
  if edit_id is null then
    insert into public.answers (question_id,author_id,body,answer_type) values (target,actor_id,btrim(body_value),type_value)
      returning id into answer_id_value;
  else
    select * into old_answer from public.answers where id=edit_id and question_id=target and author_id=actor_id
      and hidden_at is null and deleted_at is null for update;
    if not found then raise exception 'Answer unavailable' using errcode='42501'; end if;
    select coalesce(array_agg(url order by url),'{}') into old_sources from public.answer_sources where answer_id=edit_id;
    if old_answer.body=btrim(body_value) and old_answer.answer_type=type_value and
       old_sources=array(select distinct u from unnest(source_urls) u order by u) then return edit_id; end if;
    answer_id_value := edit_id;
    if exists(select 1 from public.questions where id=target and accepted_answer_id=edit_id) then
      perform relay_internal.accept(target,null);
    end if;
    update public.answers set body=btrim(body_value),answer_type=type_value,moderation_status='pending',updated_at=now() where id=edit_id;
    delete from public.answer_sources where answer_id=edit_id;
    update public.reviews set invalidated_at=now() where answer_id=edit_id and invalidated_at is null;
    perform relay_internal.reputation(actor_id,'review:'||edit_id,'review',40,false);
  end if;
  insert into public.answer_sources (answer_id,url) select answer_id_value,u from unnest(source_urls) u on conflict do nothing;
  perform relay_internal.refresh_question(target);
  update public.user_preferences set active_at=now() where user_id=actor_id;
  return answer_id_value;
end $$;

create or replace function public.relay_submit_comment(target uuid, answer_value uuid, body_value text) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor_id uuid := relay_internal.actor(); comment_id uuid; current_question public.questions;
begin
  perform relay_internal.rate(actor_id,'comment',20,interval '1 hour');
  select * into current_question from public.questions where id=target and moderation_status='approved'
    and hidden_at is null and deleted_at is null for update;
  if not found or (current_question.expires_at is not null and current_question.expires_at<=now()) then
    raise exception 'Question unavailable';
  end if;
  if current_question.anonymous then raise exception 'This anonymous question cannot receive answers'; end if;
  if answer_value is not null and not exists(select 1 from public.answers where id=answer_value and question_id=target
    and moderation_status='approved' and hidden_at is null and deleted_at is null) then raise exception 'Answer unavailable'; end if;
  insert into public.comments(question_id,answer_id,author_id,body) values(target,answer_value,actor_id,btrim(body_value)) returning id into comment_id;
  return comment_id;
end $$;

create or replace function public.relay_search(query_value text,topic_value text,university_value uuid,status_value text,sort_value text,page_value integer)
returns setof public.questions language sql stable security invoker set search_path = '' as $$
  select q.* from public.questions q where q.moderation_status='approved' and q.hidden_at is null and q.deleted_at is null
    and (q.expires_at is null or q.expires_at>now())
    and (coalesce(btrim(query_value),'')='' or q.search_document @@ websearch_to_tsquery('simple'::regconfig,left(query_value,150)))
    and (topic_value is null or exists(select 1 from public.question_topics qt where qt.question_id=q.id and qt.topic_slug=topic_value))
    and (university_value is null or q.university_id=university_value)
    and (status_value is null or q.status=status_value)
  order by case when sort_value='helpful' then q.helpful_count end desc,
    case when sort_value='unanswered' then (q.status='open') end desc,
    case when coalesce(btrim(query_value),'')<>'' then ts_rank(q.search_document,websearch_to_tsquery('simple'::regconfig,left(query_value,150))) end desc,
    q.created_at desc,q.id
  limit 12 offset greatest(0,least(coalesce(page_value,0),1000))*12;
$$;

create or replace function public.relay_ranked_answers(target uuid, order_value text, page_value integer)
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
    and (q.expires_at is null or q.expires_at>now())
    and a.moderation_status='approved' and a.hidden_at is null and a.deleted_at is null
  order by (a.id is not distinct from q.accepted_answer_id) desc,
    case when order_value='newest' then a.created_at end desc nulls last,
    case when order_value is distinct from 'newest' then
      20*ln(1+greatest(0,a.helpful_count)::numeric) + badges.weight + case when review.answer_id is not null then 12 else 0 end
    end desc nulls last,
    a.created_at asc,a.id
  limit 21 offset greatest(0,least(coalesce(page_value,0),1000))*20;
$$;

revoke execute on function public.relay_create_anonymous_question(text,text,text,uuid,text[],text,text) from public, anon, authenticated;
grant execute on function public.relay_create_anonymous_question(text,text,text,uuid,text[],text,text) to anon;

commit;
