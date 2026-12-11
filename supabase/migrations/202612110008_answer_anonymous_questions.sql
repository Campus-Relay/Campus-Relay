begin;

-- Signed-in members can answer and comment on an anonymous question. The replies expire with it.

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
  if answer_value is not null and not exists(select 1 from public.answers where id=answer_value and question_id=target
    and moderation_status='approved' and hidden_at is null and deleted_at is null) then raise exception 'Answer unavailable'; end if;
  insert into public.comments(question_id,answer_id,author_id,body) values(target,answer_value,actor_id,btrim(body_value)) returning id into comment_id;
  return comment_id;
end $$;

-- Remove an accepted answer's XP before an expired anonymous question is deleted.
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
    'approved', true, now() + interval '1 day')
  returning * into q;

  insert into public.question_topics (question_id, topic_slug)
    select q.id, topic from unnest(array[topic_value] || coalesce(extra_topics, '{}')) topic on conflict do nothing;
  update public.board_updates set version = version + 1 where id = 1;
  return q.slug;
end $$;

commit;
