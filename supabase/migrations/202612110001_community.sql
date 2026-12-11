
begin;
create schema if not exists relay_internal;
revoke all on schema relay_internal from public, anon, authenticated;

create table public.universities (
  id uuid primary key default gen_random_uuid(), slug text unique not null,
  name text not null, location text not null, website text not null
);
create table public.topics (slug text primary key, name text not null);
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null check (char_length(display_name) between 2 and 60),
  bio text not null default '' check (char_length(bio) <= 400),
  university_id uuid references public.universities,
  created_at timestamptz not null default now()
);
create table public.user_preferences (
  user_id uuid primary key references public.profiles on delete cascade,
  mode text not null check (mode in ('explorer','guide','both')),
  interests text[] not null default '{}', available boolean not null default true,
  match_notifications boolean not null default true, language text,
  active_at timestamptz not null default now(), deletion_requested_at timestamptz
);
create table public.user_roles (
  user_id uuid primary key references auth.users on delete cascade,
  role text not null check (role in ('moderator','admin'))
);
create table public.expertise (
  user_id uuid references public.profiles on delete cascade,
  topic_slug text references public.topics, primary key (user_id,topic_slug)
);
create table relay_internal.restrictions (
  user_id uuid primary key references auth.users on delete cascade,
  restricted_at timestamptz not null default now()
);
create table relay_internal.blocks (
  user_id uuid references auth.users on delete cascade,
  blocked_id uuid references auth.users on delete cascade,
  primary key (user_id,blocked_id), check (user_id <> blocked_id)
);

create table public.questions (
  id uuid primary key default gen_random_uuid(), author_id uuid references public.profiles on delete set null,
  title text not null check (char_length(title) between 12 and 150),
  slug text unique not null, body text not null check (char_length(body) between 30 and 5000),
  university_id uuid references public.universities, primary_topic text not null references public.topics,
  status text not null default 'open' check (status in ('open','discussion','resolved')),
  accepted_answer_id uuid, answer_count integer not null default 0,
  helpful_count integer not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, hidden_at timestamptz, language text,
  search_document tsvector generated always as (
    setweight(to_tsvector('simple'::regconfig,title),'A') || setweight(to_tsvector('simple'::regconfig,body),'B')
  ) stored
);
create table public.question_topics (
  question_id uuid references public.questions on delete cascade, topic_slug text references public.topics,
  primary key (question_id,topic_slug)
);
create table public.answers (
  id uuid primary key default gen_random_uuid(), question_id uuid not null references public.questions on delete cascade,
  author_id uuid references public.profiles on delete set null,
  body text not null check (char_length(body) between 20 and 7000),
  answer_type text not null check (answer_type in ('personal_experience','general_information','policy_claim')),
  helpful_count integer not null default 0, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), deleted_at timestamptz, hidden_at timestamptz,
  unique (question_id,id)
);
alter table public.questions add constraint accepted_answer_same_question
  foreign key (id,accepted_answer_id) references public.answers(question_id,id) on delete set null (accepted_answer_id);
create table public.answer_sources (
  id uuid primary key default gen_random_uuid(), answer_id uuid not null references public.answers on delete cascade,
  url text not null check (url ~ '^https?://[^[:space:]/?#]+' and char_length(url) <= 2048),
  unique(answer_id,url)
);
create table public.answer_votes (
  answer_id uuid references public.answers on delete cascade, user_id uuid references public.profiles on delete cascade,
  created_at timestamptz not null default now(), primary key (answer_id,user_id)
);
create table public.question_votes (
  question_id uuid references public.questions on delete cascade, user_id uuid references public.profiles on delete cascade,
  created_at timestamptz not null default now(), primary key (question_id,user_id)
);
create table public.reputation_events (
  id bigint generated always as identity primary key, recipient_id uuid not null references public.profiles on delete cascade,
  event_key text not null, kind text not null, points integer not null,
  revision integer not null, created_at timestamptz not null default now(), unique (event_key,revision)
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(), recipient_id uuid not null references public.profiles on delete cascade,
  question_id uuid not null references public.questions on delete cascade, kind text not null,
  created_at timestamptz not null default now(), read_at timestamptz,
  unique (recipient_id,question_id,kind)
);
create table public.bookmarks (
  user_id uuid references public.profiles on delete cascade, question_id uuid references public.questions on delete cascade,
  created_at timestamptz not null default now(), primary key (user_id,question_id)
);
create table public.reports (
  id uuid primary key default gen_random_uuid(), reporter_id uuid references public.profiles on delete set null,
  question_id uuid not null references public.questions on delete cascade,
  answer_id uuid, reason text not null check (reason in ('spam','harassment','personal_information','misleading_information','scam','inappropriate_content','other')),
  details text not null default '' check (char_length(details)<=1000),
  resolved_at timestamptz, created_at timestamptz not null default now(),
  foreign key (question_id,answer_id) references public.answers(question_id,id) on delete cascade
);
create table public.reviews (
  answer_id uuid primary key references public.answers on delete cascade,
  reviewer_id uuid references public.profiles on delete set null,
  result text not null check (result in ('verified','needs_changes')),
  notes text not null check (char_length(notes) between 5 and 2000), reviewed_at timestamptz not null default now(),
  due_at timestamptz not null, invalidated_at timestamptz
);
create table public.official_resources (
  slug text primary key, name text not null, provider text not null, description text not null,
  url text not null check (url ~ '^https://'), checked_on date
);
create table public.moderation_log (
  id bigint generated always as identity primary key, moderator_id uuid references public.profiles on delete set null,
  action text not null, target_id uuid not null, reason text not null,
  created_at timestamptz not null default now()
);
create table relay_internal.write_rates (
  user_id uuid references auth.users on delete cascade, kind text, window_start timestamptz,
  hits integer not null, primary key (user_id,kind,window_start)
);
create index questions_status_date on public.questions (status,created_at desc,id) where hidden_at is null and deleted_at is null;
create index questions_university_date on public.questions (university_id,created_at desc);
create index questions_author_date on public.questions (author_id,created_at desc);
create index questions_date on public.questions (created_at desc,id) where hidden_at is null and deleted_at is null;
create index questions_fts on public.questions using gin (search_document);
create index question_topics_topic on public.question_topics (topic_slug,question_id);
create index answers_question_created on public.answers (question_id,created_at);
create index answers_author_created on public.answers (author_id,created_at desc);
create index notifications_inbox on public.notifications (recipient_id,read_at,created_at desc);
create index reputation_recipient on public.reputation_events (recipient_id,created_at);
create index reports_queue on public.reports (resolved_at,created_at);
create index expertise_topic on public.expertise (topic_slug,user_id);

do $$
declare relation text;
begin
  foreach relation in array array['universities','topics','profiles','user_preferences','user_roles','expertise',
    'questions','question_topics','answers','answer_sources','answer_votes','question_votes','reputation_events',
    'notifications','bookmarks','reports','reviews','official_resources','moderation_log'] loop
    execute format('alter table public.%I enable row level security', relation);
    execute format('revoke all on public.%I from anon, authenticated, public', relation);
  end loop;
end $$;

create function public.relay_is_moderator() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id=auth.uid() and role in ('moderator','admin'));
$$;
revoke execute on function public.relay_is_moderator() from public, anon, authenticated;
grant execute on function public.relay_is_moderator() to authenticated;

grant select on public.universities, public.topics, public.profiles, public.questions, public.question_topics,
  public.answers, public.answer_sources, public.reviews, public.official_resources to anon, authenticated;
grant select on public.user_preferences, public.expertise, public.answer_votes, public.question_votes,
  public.reputation_events, public.notifications, public.bookmarks, public.reports, public.user_roles,
  public.moderation_log to authenticated;

create policy universities_public on public.universities for select using (true);
create policy topics_public on public.topics for select using (true);
create policy profiles_public on public.profiles for select using (true);
create policy resources_public on public.official_resources for select using (checked_on is not null);
create policy questions_visible on public.questions for select using (hidden_at is null and deleted_at is null);
create policy questions_mod on public.questions for select to authenticated using ((select public.relay_is_moderator()));
create policy question_topics_visible on public.question_topics for select using (exists (
  select 1 from public.questions q where q.id=question_id and q.hidden_at is null and q.deleted_at is null));
create policy answers_visible on public.answers for select using (hidden_at is null and deleted_at is null and exists (
  select 1 from public.questions q where q.id=question_id and q.hidden_at is null and q.deleted_at is null));
create policy answers_mod on public.answers for select to authenticated using ((select public.relay_is_moderator()));
create policy answer_sources_visible on public.answer_sources for select using (exists (
  select 1 from public.answers a join public.questions q on q.id=a.question_id where a.id=answer_id and a.hidden_at is null and a.deleted_at is null and q.hidden_at is null and q.deleted_at is null));
create policy sources_mod on public.answer_sources for select to authenticated using ((select public.relay_is_moderator()));
create policy reviews_visible on public.reviews for select using (invalidated_at is null and exists (
  select 1 from public.answers a join public.questions q on q.id=a.question_id where a.id=answer_id and a.hidden_at is null and a.deleted_at is null and q.hidden_at is null and q.deleted_at is null));
create policy preferences_own on public.user_preferences for select to authenticated using (user_id=(select auth.uid()));
create policy expertise_own on public.expertise for select to authenticated using (user_id=(select auth.uid()));
create policy question_votes_own on public.question_votes for select to authenticated using (user_id=(select auth.uid()));
create policy answer_votes_own on public.answer_votes for select to authenticated using (user_id=(select auth.uid()));
create policy reputation_own on public.reputation_events for select to authenticated using (recipient_id=(select auth.uid()));
create policy notifications_own on public.notifications for select to authenticated using (recipient_id=(select auth.uid()));
create policy bookmarks_own on public.bookmarks for select to authenticated using (user_id=(select auth.uid()));
create policy roles_admin on public.user_roles for select to authenticated using (user_id=(select auth.uid()));
create policy reports_mod on public.reports for select to authenticated using ((select public.relay_is_moderator()));
create policy audit_mod on public.moderation_log for select to authenticated using ((select public.relay_is_moderator()));

create function relay_internal.actor(needs_profile boolean default true) returns uuid
language plpgsql set search_path = '' as $$
declare actor_id uuid := auth.uid();
begin
  if actor_id is null then raise exception 'Sign in to continue' using errcode='42501'; end if;
  if not exists (select 1 from auth.users where id=actor_id and email_confirmed_at is not null) then
    raise exception 'Verify your email to continue' using errcode='42501';
  end if;
  if exists (select 1 from relay_internal.restrictions where user_id=actor_id) then
    raise exception 'This account is restricted' using errcode='42501';
  end if;
  if needs_profile and not exists (select 1 from public.profiles where id=actor_id) then
    raise exception 'Finish setting up your profile first' using errcode='42501';
  end if;
  return actor_id;
end $$;

create function relay_internal.rate(actor_id uuid, action text, maximum integer, duration interval) returns void
language plpgsql set search_path = '' as $$
declare total integer;
begin
  insert into relay_internal.write_rates as r values (actor_id,action,date_bin(duration,now(),'2020-01-01 00:00:00+00'),1)
  on conflict (user_id,kind,window_start) do update set hits=r.hits+1 returning hits into total;
  if total>maximum then raise exception 'Rate limit reached. Try again later' using errcode='P0001'; end if;
end $$;

create function relay_internal.reputation(recipient uuid, event text, category text, award integer, enabled boolean) returns void
language plpgsql set search_path = '' as $$
declare balance integer; version integer; change integer;
begin
  if recipient is null then return; end if;
  perform pg_advisory_xact_lock(hashtextextended(event,0));
  select coalesce(sum(points),0), coalesce(max(revision),0) into balance,version
    from public.reputation_events where event_key=event;
  change := (case when enabled then award else 0 end)-balance;
  if change<>0 then
    insert into public.reputation_events (recipient_id,event_key,kind,points,revision)
    values (recipient,event,category,change,version+1);
  end if;
end $$;

create function relay_internal.refresh_question(target uuid) returns void
language plpgsql set search_path = '' as $$
declare q public.questions; count_visible integer; accepted uuid;
begin
  select * into q from public.questions where id=target for update;
  select count(*) into count_visible from public.answers where question_id=target and hidden_at is null and deleted_at is null;
  select id into accepted from public.answers where id=q.accepted_answer_id and question_id=target and hidden_at is null and deleted_at is null;
  update public.questions set answer_count=count_visible,accepted_answer_id=accepted,
    status=case when accepted is not null then 'resolved' when count_visible>0 then 'discussion' else 'open' end,
    updated_at=now() where id=target;
end $$;

create function public.relay_save_profile(
  name_value text, username_value text, bio_value text, university_value uuid, account_mode text,
  interests_value text[], expertise_value text[], available_value boolean, notify_value boolean, language_value text
) returns void language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := relay_internal.actor(false);
begin
  perform relay_internal.rate(actor_id,'profile',20,interval '1 hour');
  if cardinality(interests_value)>12 or cardinality(expertise_value)>12 or char_length(language_value)>20
     or exists (select 1 from unnest(interests_value) i where not exists(select 1 from public.topics where slug=i)) then
    raise exception 'Select valid topics and language';
  end if;
  insert into public.profiles (id,display_name,username,bio,university_id)
    values (actor_id,btrim(name_value),lower(btrim(username_value)),coalesce(btrim(bio_value),''),university_value)
  on conflict (id) do update set display_name=excluded.display_name,username=excluded.username,bio=excluded.bio,university_id=excluded.university_id;
  insert into public.user_preferences (user_id,mode,interests,available,match_notifications,language)
    values (actor_id,account_mode,coalesce(interests_value,'{}'),available_value,notify_value,nullif(btrim(language_value),''))
  on conflict (user_id) do update set mode=excluded.mode,interests=excluded.interests,available=excluded.available,
    match_notifications=excluded.match_notifications,language=excluded.language,active_at=now();
  delete from public.expertise where user_id=actor_id;
  insert into public.expertise (user_id,topic_slug) select actor_id,topic from unnest(expertise_value) topic on conflict do nothing;
end $$;

create function public.relay_create_question(
  title_value text, body_value text, topic_value text, university_value uuid, extra_topics text[], language_value text
) returns text language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := relay_internal.actor(); q public.questions; new_id uuid := gen_random_uuid();
begin
  perform relay_internal.rate(actor_id,'question',5,interval '1 hour');
  if cardinality(extra_topics)>4 or char_length(language_value)>20 then raise exception 'Too many topics or invalid language'; end if;
  insert into public.questions(id,author_id,title,slug,body,university_id,primary_topic,language)
  values (new_id,actor_id,btrim(title_value),
    coalesce(nullif(trim(both '-' from left(regexp_replace(lower(btrim(title_value)),'[^a-z0-9]+','-','g'),65)),''),'question')||'-'||new_id,
    btrim(body_value),university_value,topic_value,nullif(btrim(language_value),''))
  returning * into q;
  insert into public.question_topics (question_id,topic_slug)
    select q.id,topic from unnest(array[topic_value]||coalesce(extra_topics,'{}')) topic on conflict do nothing;
  update public.user_preferences set active_at=now() where user_id=actor_id;
  insert into public.notifications (recipient_id,question_id,kind)
    select candidate.user_id,q.id,'matched_question'
    from (
      select prefs.user_id,
        (case when q.university_id is not null and p.university_id=q.university_id then 40 else 0 end)
        + (case when exists (select 1 from public.expertise e join public.question_topics qt on qt.topic_slug=e.topic_slug
            where e.user_id=p.id and qt.question_id=q.id) then 35 else 0 end)
        + least(10,greatest(0,coalesce((select sum(r.points) from public.reputation_events r where r.recipient_id=p.id),0)/50.0))
        + (case when prefs.active_at>=now()-interval '14 days' then 10 else 0 end)
        + (case when q.language is not null and lower(q.language)=lower(prefs.language) then 5 else 0 end) as score
      from public.user_preferences prefs join public.profiles p on p.id=prefs.user_id
      where prefs.mode in ('guide','both') and prefs.available and prefs.match_notifications
        and prefs.deletion_requested_at is null and p.id<>actor_id
        and not exists (select 1 from relay_internal.restrictions r where r.user_id=p.id)
        and not exists (select 1 from relay_internal.blocks b where
          (b.user_id=p.id and b.blocked_id=actor_id) or (b.blocked_id=p.id and b.user_id=actor_id))
    ) candidate
    join public.user_preferences lock_prefs on lock_prefs.user_id=candidate.user_id
    where candidate.score>=50
      and (select count(*) from public.notifications n where n.recipient_id=candidate.user_id
        and n.kind='matched_question' and n.created_at>=now()-interval '24 hours')<5
    order by candidate.score desc,candidate.user_id limit 3
    for update of lock_prefs skip locked
    on conflict do nothing;
  return q.slug;
end $$;

create function public.relay_edit_question(target uuid,title_value text,body_value text) returns void
language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := relay_internal.actor();
begin
  perform relay_internal.rate(actor_id,'edit_question',20,interval '1 hour');
  update public.questions set title=btrim(title_value),body=btrim(body_value),updated_at=now()
    where id=target and author_id=actor_id and hidden_at is null and deleted_at is null;
  if not found then raise exception 'Question unavailable' using errcode='42501'; end if;
end $$;

create function public.relay_save_answer(target uuid, edit_id uuid, body_value text, type_value text, source_urls text[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := relay_internal.actor(); answer_id_value uuid; old_answer public.answers; old_sources text[];
begin
  perform relay_internal.rate(actor_id,'answer',15,interval '1 hour');
  if cardinality(source_urls)>5 or exists (select 1 from unnest(source_urls) u where
    u is null or u !~ '^https?://[^[:space:]/?#]+' or u ~ '[[:space:][:cntrl:]\\]' or char_length(u)>2048) then
    raise exception 'Provide up to five valid HTTP or HTTPS source links';
  end if;
  perform 1 from public.questions where id=target and hidden_at is null and deleted_at is null for update;
  if not found then raise exception 'Question unavailable'; end if;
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
    update public.answers set body=btrim(body_value),answer_type=type_value,updated_at=now() where id=edit_id;
    delete from public.answer_sources where answer_id=edit_id;
    update public.reviews set invalidated_at=now() where answer_id=edit_id and invalidated_at is null;
    perform relay_internal.reputation(actor_id,'review:'||edit_id,'review',40,false);
  end if;
  insert into public.answer_sources (answer_id,url) select answer_id_value,u from unnest(source_urls) u on conflict do nothing;
  perform relay_internal.refresh_question(target);
  update public.user_preferences set active_at=now() where user_id=actor_id;
  return answer_id_value;
end $$;

create function relay_internal.accept(target uuid, answer_value uuid) returns void
language plpgsql set search_path = '' as $$
declare q public.questions; old_author uuid; new_author uuid; first_answer uuid;
begin
  select * into q from public.questions where id=target for update;
  if q.accepted_answer_id is not distinct from answer_value then return; end if;
  if answer_value is not null then
    select author_id into new_author from public.answers where id=answer_value and question_id=target and hidden_at is null and deleted_at is null;
    if not found then raise exception 'Choose a visible answer to this question'; end if;
    if new_author=q.author_id then raise exception 'Choose an answer from another student'; end if;
  end if;
  if q.accepted_answer_id is not null then
    select author_id into old_author from public.answers where id=q.accepted_answer_id;
    perform relay_internal.reputation(old_author,'accept:'||q.accepted_answer_id,'accept',25,false);
    perform relay_internal.reputation(old_author,'first:'||q.accepted_answer_id,'first',10,false);
  end if;
  if answer_value is not null then
    select id into first_answer from public.answers where question_id=target and hidden_at is null and deleted_at is null
      and author_id is not null and author_id is distinct from q.author_id order by created_at,id limit 1;
    perform relay_internal.reputation(new_author,'accept:'||answer_value,'accept',25,true);
    if first_answer=answer_value then perform relay_internal.reputation(new_author,'first:'||answer_value,'first',10,true); end if;
  end if;
  update public.questions set accepted_answer_id=answer_value where id=target;
  perform relay_internal.refresh_question(target);
end $$;

create function public.relay_accept(target uuid, answer_value uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := relay_internal.actor();
begin
  perform relay_internal.rate(actor_id,'accept',20,interval '1 hour');
  perform 1 from public.questions where id=target and author_id=actor_id and hidden_at is null and deleted_at is null for update;
  if not found then raise exception 'Only the question author can accept an answer' using errcode='42501'; end if;
  perform relay_internal.accept(target,answer_value);
end $$;

create function public.relay_vote(target uuid, answer_value uuid, enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := relay_internal.actor(); author_value uuid; changed integer;
begin
  perform relay_internal.rate(actor_id,'vote',60,interval '1 hour');
  select author_id into author_value from public.questions where id=target and hidden_at is null and deleted_at is null for update;
  if not found then raise exception 'Question unavailable'; end if;
  if answer_value is not null then
    select author_id into author_value from public.answers where id=answer_value and question_id=target and hidden_at is null and deleted_at is null for update;
    if not found then raise exception 'Answer unavailable'; end if;
  end if;
  if actor_id=author_value then raise exception 'You cannot vote on your own contribution'; end if;
  if answer_value is not null then
    if enabled then insert into public.answer_votes values (answer_value,actor_id,now()) on conflict do nothing;
    else delete from public.answer_votes where answer_id=answer_value and user_id=actor_id; end if;
    get diagnostics changed=row_count;
    update public.answers set helpful_count=helpful_count+case when enabled then changed else -changed end where id=answer_value;
    perform relay_internal.reputation(author_value,'vote:a:'||answer_value||':'||actor_id,'vote',3,enabled);
  else
    if enabled then insert into public.question_votes values (target,actor_id,now()) on conflict do nothing;
    else delete from public.question_votes where question_id=target and user_id=actor_id; end if;
    get diagnostics changed=row_count;
    update public.questions set helpful_count=helpful_count+case when enabled then changed else -changed end where id=target;
    perform relay_internal.reputation(author_value,'vote:q:'||target||':'||actor_id,'vote',3,enabled);
  end if;
end $$;

create function public.relay_bookmark(target uuid, enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := relay_internal.actor();
begin
  perform relay_internal.rate(actor_id,'bookmark',120,interval '1 hour');
  if enabled then
    insert into public.bookmarks (user_id,question_id)
      select actor_id,id from public.questions where id=target and hidden_at is null and deleted_at is null on conflict do nothing;
  else delete from public.bookmarks where user_id=actor_id and question_id=target;
  end if;
end $$;

create function public.relay_report(target uuid, answer_value uuid, reason_value text, details_value text) returns void
language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := relay_internal.actor();
begin
  perform relay_internal.rate(actor_id,'report',10,interval '1 hour');
  if not exists (select 1 from public.questions where id=target and hidden_at is null and deleted_at is null) or
    (answer_value is not null and not exists (select 1 from public.answers where id=answer_value and question_id=target and hidden_at is null and deleted_at is null))
    then raise exception 'Content unavailable'; end if;
  if exists (select 1 from public.reports where reporter_id=actor_id and question_id=target and answer_id is not distinct from answer_value and resolved_at is null) then return; end if;
  insert into public.reports (reporter_id,question_id,answer_id,reason,details) values (actor_id,target,answer_value,reason_value,coalesce(details_value,''))
  on conflict do nothing;
end $$;

create function public.relay_read_notification(target uuid) returns void
language sql security definer set search_path = '' as $$
  update public.notifications set read_at=coalesce(read_at,now()) where recipient_id=auth.uid() and (target is null or id=target);
$$;

create function public.relay_request_deletion() returns void
language sql security definer set search_path = '' as $$
  update public.user_preferences set deletion_requested_at=coalesce(deletion_requested_at,now()),available=false,match_notifications=false
  where user_id=auth.uid();
$$;

create function public.relay_moderate(target uuid, operation text, reason_value text) returns void
language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := auth.uid(); report_value public.reports; author_value uuid; accepted uuid;
begin
  if not public.relay_is_moderator() or not exists(select 1 from public.profiles where id=actor_id) then
    raise exception 'Moderator access required' using errcode='42501';
  end if;
  if reason_value is null or char_length(btrim(reason_value)) not between 5 and 2000 then raise exception 'Provide a moderation reason'; end if;
  select * into report_value from public.reports where id=target for update;
  if not found then raise exception 'Report unavailable'; end if;
  if operation in ('hide','restore','restrict','unrestrict') then
    select accepted_answer_id,author_id into accepted,author_value from public.questions where id=report_value.question_id for update;
    if report_value.answer_id is not null then
      select author_id into author_value from public.answers where id=report_value.answer_id for update;
    end if;
    if operation='restrict' then
      if author_value is null or exists(select 1 from public.user_roles where user_id=author_value) then raise exception 'This account cannot be restricted here'; end if;
      insert into relay_internal.restrictions(user_id) values(author_value) on conflict do nothing;
    elsif operation='unrestrict' then
      delete from relay_internal.restrictions where user_id=author_value;
    elsif report_value.answer_id is null then
      if operation='hide' and accepted is not null then perform relay_internal.accept(report_value.question_id,null); end if;
      update public.questions set hidden_at=case when operation='hide' then now() else null end where id=report_value.question_id;
    else
      if operation='hide' and accepted=report_value.answer_id then perform relay_internal.accept(report_value.question_id,null); end if;
      update public.answers set hidden_at=case when operation='hide' then now() else null end where id=report_value.answer_id;
      perform relay_internal.refresh_question(report_value.question_id);
    end if;
  elsif operation='resolve' then
    update public.reports set resolved_at=coalesce(resolved_at,now()) where id=target;
  else
    raise exception 'Unknown moderation operation';
  end if;
  insert into public.moderation_log (moderator_id,action,target_id,reason) values (actor_id,operation,target,btrim(reason_value));
end $$;

create function public.relay_review(target uuid,result_value text,reason_value text,due_value timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := auth.uid(); author_value uuid; question_value uuid;
begin
  if not public.relay_is_moderator() or not exists(select 1 from public.profiles where id=actor_id) then
    raise exception 'Moderator access required' using errcode='42501';
  end if;
  select question_id into question_value from public.answers where id=target;
  perform 1 from public.questions where id=question_value and hidden_at is null and deleted_at is null for update;
  if not found then raise exception 'Question unavailable'; end if;
  select author_id into author_value from public.answers where id=target and hidden_at is null and deleted_at is null for update;
  if not found or author_value=actor_id or due_value is null or due_value<=now() or due_value>now()+interval '2 years' then raise exception 'Choose eligible content and a future review date'; end if;
  insert into public.reviews (answer_id,reviewer_id,result,notes,due_at) values (target,actor_id,result_value,btrim(reason_value),due_value)
  on conflict (answer_id) do update set reviewer_id=excluded.reviewer_id,result=excluded.result,notes=excluded.notes,
    due_at=excluded.due_at,reviewed_at=now(),invalidated_at=null;
  perform relay_internal.reputation(author_value,'review:'||target,'review',40,result_value='verified');
  insert into public.moderation_log (moderator_id,action,target_id,reason) values (actor_id,'review_'||result_value,target,btrim(reason_value));
end $$;

create function public.relay_search(query_value text,topic_value text,university_value uuid,status_value text,sort_value text,page_value integer)
returns setof public.questions language sql stable security invoker set search_path = '' as $$
  select q.* from public.questions q where q.hidden_at is null and q.deleted_at is null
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

create function public.relay_leaderboard(recent boolean, username_value text default null)
returns table (username text, display_name text, points bigint)
language sql stable security definer set search_path = '' as $$
  select p.username,p.display_name,coalesce(sum(r.points),0)::bigint from public.profiles p
    left join public.reputation_events r on r.recipient_id=p.id and (not recent or r.created_at>=now()-interval '30 days')
  where (username_value is null or p.username=username_value)
    and not exists (select 1 from relay_internal.restrictions x where x.user_id=p.id)
  group by p.id having username_value is not null or coalesce(sum(r.points),0)>0
  order by coalesce(sum(r.points),0) desc,p.username limit 50;
$$;

do $$
declare fn regprocedure;
begin
  for fn in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname like 'relay\_%' and p.proname<>'relay_is_moderator'
  loop
    execute format('revoke execute on function %s from public, anon, authenticated',fn);
    execute format('grant execute on function %s to authenticated',fn);
  end loop;
end $$;
grant execute on function public.relay_search(text,text,uuid,text,text,integer),public.relay_leaderboard(boolean,text) to anon;
revoke execute on all functions in schema relay_internal from public, anon, authenticated;
commit;
