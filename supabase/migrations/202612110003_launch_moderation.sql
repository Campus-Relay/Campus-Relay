begin;

-- Discussion status remains open/discussion/resolved. Publication has a separate lifecycle.
alter table public.questions add column moderation_status text not null default 'approved'
  check (moderation_status in ('pending','approved','rejected'));
alter table public.questions alter column moderation_status set default 'pending';
alter table public.answers add column moderation_status text not null default 'approved'
  check (moderation_status in ('pending','approved','rejected'));
alter table public.answers alter column moderation_status set default 'pending';
alter table public.user_roles drop constraint user_roles_role_check;
alter table public.user_roles add constraint user_roles_role_check check(role in ('guide','moderator','admin'));
alter table public.universities add column archived_at timestamptz;
alter table public.official_resources add column archived_at timestamptz;

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions on delete cascade,
  answer_id uuid,
  author_id uuid references public.profiles on delete set null,
  body text not null check(char_length(btrim(body)) between 3 and 2000),
  moderation_status text not null default 'pending' check(moderation_status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  foreign key(question_id,answer_id) references public.answers(question_id,id) on delete cascade
);
create table public.profile_badges (
  user_id uuid references public.profiles on delete cascade,
  badge text check(badge in ('verified_student','senior_guide','top_contributor','founding_guide')),
  granted_at timestamptz not null default now(),
  primary key(user_id,badge)
);
create table public.knowledge_articles (
  slug text primary key check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  title text not null check(char_length(btrim(title)) between 5 and 150),
  body text not null check(char_length(btrim(body)) between 20 and 12000),
  archived_at timestamptz,
  updated_at timestamptz not null default now()
);
create table public.board_updates (
  id smallint primary key check(id=1),
  version bigint not null default 0
);
insert into public.board_updates(id) values (1);
do $$
declare table_name text;
begin
  foreach table_name in array array['comments','profile_badges','knowledge_articles','board_updates'] loop
    execute format('alter table public.%I enable row level security',table_name);
    execute format('revoke all on public.%I from public, anon, authenticated',table_name);
    execute format('grant select on public.%I to anon, authenticated',table_name);
  end loop;
end $$;

create index questions_moderation_queue on public.questions(moderation_status,created_at,id);
create index answers_moderation_queue on public.answers(moderation_status,created_at,id);
create index comments_by_question on public.comments(question_id,created_at,id);
create index comments_moderation_queue on public.comments(moderation_status,created_at,id);

create function public.relay_is_admin() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.user_roles r join auth.users u on u.id=r.user_id
    where r.user_id=auth.uid() and r.role='admin' and u.email_confirmed_at is not null
      and not exists(select 1 from relay_internal.restrictions x where x.user_id=r.user_id));
$$;
create or replace function public.relay_is_moderator() returns boolean language sql stable security definer set search_path='' as $$
  select public.relay_is_admin();
$$;

alter policy universities_public on public.universities using (archived_at is null);
alter policy resources_public on public.official_resources using (archived_at is null and checked_on is not null);
create policy universities_admin on public.universities for select to authenticated using ((select public.relay_is_admin()));
create policy resources_admin on public.official_resources for select to authenticated using ((select public.relay_is_admin()));
create policy articles_visible on public.knowledge_articles for select using (archived_at is null);
create policy articles_admin on public.knowledge_articles for select to authenticated using ((select public.relay_is_admin()));
create policy badges_visible on public.profile_badges for select using (true);
create policy board_updates_visible on public.board_updates for select using (true);

alter policy questions_visible on public.questions using (moderation_status='approved' and hidden_at is null and deleted_at is null);
alter policy question_topics_visible on public.question_topics using (exists (
  select 1 from public.questions q where q.id=question_id and q.moderation_status='approved' and q.hidden_at is null and q.deleted_at is null));
alter policy answers_visible on public.answers using (moderation_status='approved' and hidden_at is null and deleted_at is null and exists (
  select 1 from public.questions q where q.id=question_id and q.moderation_status='approved' and q.hidden_at is null and q.deleted_at is null));
alter policy answer_sources_visible on public.answer_sources using (exists (
  select 1 from public.answers a join public.questions q on q.id=a.question_id where a.id=answer_id
    and a.moderation_status='approved' and a.hidden_at is null and a.deleted_at is null
    and q.moderation_status='approved' and q.hidden_at is null and q.deleted_at is null));
alter policy reviews_visible on public.reviews using (invalidated_at is null and exists (
  select 1 from public.answers a join public.questions q on q.id=a.question_id where a.id=answer_id
    and a.moderation_status='approved' and a.hidden_at is null and a.deleted_at is null
    and q.moderation_status='approved' and q.hidden_at is null and q.deleted_at is null));
create policy comments_visible on public.comments for select using (moderation_status='approved' and exists (
  select 1 from public.questions q where q.id=question_id and q.moderation_status='approved' and q.hidden_at is null and q.deleted_at is null
) and (answer_id is null or exists (select 1 from public.answers a where a.id=answer_id
  and a.moderation_status='approved' and a.hidden_at is null and a.deleted_at is null)));
create policy comments_admin on public.comments for select to authenticated using ((select public.relay_is_admin()));

create function relay_internal.admin_actor() returns uuid language plpgsql set search_path='' as $$
declare actor_id uuid := relay_internal.actor();
begin
  -- Serialize role and suspension checks with promotions/demotions.
  perform pg_advisory_xact_lock(234950012);
  if not public.relay_is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  return actor_id;
end $$;

create function relay_internal.match_guides(target uuid) returns void language plpgsql set search_path='' as $$
declare q public.questions; actor_id uuid;
begin
  select * into q from public.questions where id=target and moderation_status='approved' and hidden_at is null and deleted_at is null;
  if not found then return; end if;
  actor_id := q.author_id;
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
      where exists(select 1 from public.user_roles r where r.user_id=p.id and r.role='guide') and prefs.available and prefs.match_notifications
        and prefs.deletion_requested_at is null and p.id is distinct from actor_id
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

end $$;

create or replace function public.relay_create_question(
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
  return q.slug;
end $$;

create or replace function relay_internal.refresh_question(target uuid) returns void
language plpgsql set search_path = '' as $$
declare q public.questions; count_visible integer; accepted uuid;
begin
  select * into q from public.questions where id=target for update;
  select count(*) into count_visible from public.answers where question_id=target and moderation_status='approved' and hidden_at is null and deleted_at is null;
  select id into accepted from public.answers where id=q.accepted_answer_id and question_id=target and moderation_status='approved' and hidden_at is null and deleted_at is null;
  update public.questions set answer_count=count_visible,accepted_answer_id=accepted,
    status=case when accepted is not null then 'resolved' when count_visible>0 then 'discussion' else 'open' end,
    updated_at=now() where id=target;
end $$;

create or replace function public.relay_edit_question(target uuid,title_value text,body_value text) returns void
language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := relay_internal.actor(); current_question public.questions;
begin
  perform relay_internal.rate(actor_id,'edit_question',20,interval '1 hour');
  select * into current_question from public.questions where id=target and author_id=actor_id and hidden_at is null and deleted_at is null for update;
  if not found then raise exception 'Question unavailable' using errcode='42501'; end if;
  if current_question.title=btrim(title_value) and current_question.body=btrim(body_value) then return; end if;
  if current_question.accepted_answer_id is not null then perform relay_internal.accept(target,null); end if;
  update public.questions set title=btrim(title_value),body=btrim(body_value),updated_at=now(),moderation_status='pending' where id=target;
end $$;

create or replace function public.relay_save_answer(target uuid, edit_id uuid, body_value text, type_value text, source_urls text[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := relay_internal.actor(); answer_id_value uuid; old_answer public.answers; old_sources text[];
begin
  perform relay_internal.rate(actor_id,'answer',15,interval '1 hour');
  if cardinality(source_urls)>5 or exists (select 1 from unnest(source_urls) u where
    u is null or u !~ '^https?://[^[:space:]/?#]+' or u ~ '[[:space:][:cntrl:]\\]' or char_length(u)>2048) then
    raise exception 'Provide up to five valid HTTP or HTTPS source links';
  end if;
  perform 1 from public.questions where id=target and moderation_status='approved' and hidden_at is null and deleted_at is null for update;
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

create or replace function relay_internal.accept(target uuid, answer_value uuid) returns void
language plpgsql set search_path = '' as $$
declare q public.questions; old_author uuid; new_author uuid; first_answer uuid;
begin
  select * into q from public.questions where id=target for update;
  if q.accepted_answer_id is not distinct from answer_value then return; end if;
  if answer_value is not null then
    select author_id into new_author from public.answers where id=answer_value and question_id=target and moderation_status='approved' and hidden_at is null and deleted_at is null;
    if not found then raise exception 'Choose a visible answer to this question'; end if;
    if new_author=q.author_id then raise exception 'Choose an answer from another student'; end if;
  end if;
  if q.accepted_answer_id is not null then
    select author_id into old_author from public.answers where id=q.accepted_answer_id;
    perform relay_internal.reputation(old_author,'accept:'||q.accepted_answer_id,'accept',25,false);
    perform relay_internal.reputation(old_author,'first:'||q.accepted_answer_id,'first',10,false);
  end if;
  if answer_value is not null then
    select id into first_answer from public.answers where question_id=target and moderation_status='approved' and hidden_at is null and deleted_at is null
      and author_id is not null and author_id is distinct from q.author_id order by created_at,id limit 1;
    perform relay_internal.reputation(new_author,'accept:'||answer_value,'accept',25,true);
    if first_answer=answer_value then perform relay_internal.reputation(new_author,'first:'||answer_value,'first',10,true); end if;
  end if;
  update public.questions set accepted_answer_id=answer_value where id=target;
  perform relay_internal.refresh_question(target);
end $$;

create or replace function public.relay_accept(target uuid, answer_value uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := relay_internal.actor();
begin
  perform relay_internal.rate(actor_id,'accept',20,interval '1 hour');
  perform 1 from public.questions where id=target and author_id=actor_id and moderation_status='approved' and hidden_at is null and deleted_at is null for update;
  if not found then raise exception 'Only the question author can accept an answer' using errcode='42501'; end if;
  perform relay_internal.accept(target,answer_value);
end $$;

create or replace function public.relay_vote(target uuid, answer_value uuid, enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := relay_internal.actor(); author_value uuid; changed integer;
begin
  perform relay_internal.rate(actor_id,'vote',60,interval '1 hour');
  select author_id into author_value from public.questions where id=target and moderation_status='approved' and hidden_at is null and deleted_at is null for update;
  if not found then raise exception 'Question unavailable'; end if;
  if answer_value is not null then
    select author_id into author_value from public.answers where id=answer_value and question_id=target and moderation_status='approved' and hidden_at is null and deleted_at is null for update;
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

create or replace function public.relay_bookmark(target uuid, enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := relay_internal.actor();
begin
  perform relay_internal.rate(actor_id,'bookmark',120,interval '1 hour');
  if enabled then
    insert into public.bookmarks (user_id,question_id)
      select actor_id,id from public.questions where id=target and moderation_status='approved' and hidden_at is null and deleted_at is null on conflict do nothing;
  else delete from public.bookmarks where user_id=actor_id and question_id=target;
  end if;
end $$;

create or replace function public.relay_report(target uuid, answer_value uuid, reason_value text, details_value text) returns void
language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := relay_internal.actor();
begin
  perform relay_internal.rate(actor_id,'report',10,interval '1 hour');
  if not exists (select 1 from public.questions where id=target and moderation_status='approved' and hidden_at is null and deleted_at is null) or
    (answer_value is not null and not exists (select 1 from public.answers where id=answer_value and question_id=target and moderation_status='approved' and hidden_at is null and deleted_at is null))
    then raise exception 'Content unavailable'; end if;
  if exists (select 1 from public.reports where reporter_id=actor_id and question_id=target and answer_id is not distinct from answer_value and resolved_at is null) then return; end if;
  insert into public.reports (reporter_id,question_id,answer_id,reason,details) values (actor_id,target,answer_value,reason_value,coalesce(details_value,''))
  on conflict do nothing;
end $$;

create or replace function public.relay_review(target uuid,result_value text,reason_value text,due_value timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := auth.uid(); author_value uuid; question_value uuid;
begin
  if not public.relay_is_moderator() or not exists(select 1 from public.profiles where id=actor_id) then
    raise exception 'Moderator access required' using errcode='42501';
  end if;
  select question_id into question_value from public.answers where id=target;
  perform 1 from public.questions where id=question_value and moderation_status='approved' and hidden_at is null and deleted_at is null for update;
  if not found then raise exception 'Question unavailable'; end if;
  select author_id into author_value from public.answers where id=target and moderation_status='approved' and hidden_at is null and deleted_at is null for update;
  if not found or author_value=actor_id or due_value is null or due_value<=now() or due_value>now()+interval '2 years' then raise exception 'Choose eligible content and a future review date'; end if;
  insert into public.reviews (answer_id,reviewer_id,result,notes,due_at) values (target,actor_id,result_value,btrim(reason_value),due_value)
  on conflict (answer_id) do update set reviewer_id=excluded.reviewer_id,result=excluded.result,notes=excluded.notes,
    due_at=excluded.due_at,reviewed_at=now(),invalidated_at=null;
  perform relay_internal.reputation(author_value,'review:'||target,'review',40,result_value='verified');
  insert into public.moderation_log (moderator_id,action,target_id,reason) values (actor_id,'review_'||result_value,target,btrim(reason_value));
end $$;

create or replace function public.relay_search(query_value text,topic_value text,university_value uuid,status_value text,sort_value text,page_value integer)
returns setof public.questions language sql stable security invoker set search_path = '' as $$
  select q.* from public.questions q where q.moderation_status='approved' and q.hidden_at is null and q.deleted_at is null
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

create function public.relay_submit_comment(target uuid, answer_value uuid, body_value text) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor_id uuid := relay_internal.actor(); comment_id uuid;
begin
  perform relay_internal.rate(actor_id,'comment',20,interval '1 hour');
  perform 1 from public.questions where id=target and moderation_status='approved' and hidden_at is null and deleted_at is null for update;
  if not found then raise exception 'Question unavailable'; end if;
  if answer_value is not null and not exists(select 1 from public.answers where id=answer_value and question_id=target
    and moderation_status='approved' and hidden_at is null and deleted_at is null) then raise exception 'Answer unavailable'; end if;
  insert into public.comments(question_id,answer_id,author_id,body) values(target,answer_value,actor_id,btrim(body_value)) returning id into comment_id;
  return comment_id;
end $$;

create function public.relay_admin_content(target uuid, item text, decision text, title_value text, body_value text, reason_value text)
returns void language plpgsql security definer set search_path='' as $$
declare actor_id uuid := relay_internal.admin_actor(); parent_id uuid; previous text; edited boolean; answer_author uuid; linked_answer uuid; accepted uuid;
begin
  if item is null or item not in ('question','answer','comment') or decision is null or decision not in ('edit','approved','rejected')
    or coalesce(char_length(btrim(reason_value)),0) not between 5 and 2000 then raise exception 'Invalid moderation decision or reason'; end if;
  if item='question' then parent_id:=target;
  elsif item='answer' then select question_id into parent_id from public.answers where id=target and deleted_at is null;
  else select question_id,answer_id into parent_id,linked_answer from public.comments where id=target;
  end if;
  select accepted_answer_id into accepted from public.questions where id=parent_id and deleted_at is null for update;
  if not found then raise exception 'Content unavailable'; end if;
  if decision='approved' and item<>'question' and not exists (
    select 1 from public.questions where id=parent_id and moderation_status='approved' and hidden_at is null
  ) then raise exception 'Approve the parent question first'; end if;
  if decision='approved' and linked_answer is not null and not exists (
    select 1 from public.answers where id=linked_answer and moderation_status='approved' and hidden_at is null and deleted_at is null
  ) then raise exception 'Approve the parent answer first'; end if;
  if item='question' then
    select moderation_status into previous from public.questions where id=target;
    if decision='rejected' and accepted is not null then perform relay_internal.accept(parent_id,null); end if;
    update public.questions set title=coalesce(btrim(title_value),title),body=coalesce(btrim(body_value),body),
      moderation_status=case when decision='edit' then moderation_status else decision end,updated_at=now()
      where id=target;
    if decision='approved' and previous<>'approved' then perform relay_internal.match_guides(target); end if;
  elsif item='answer' then
    select moderation_status, author_id, body is distinct from coalesce(btrim(body_value),body) into previous,answer_author,edited
      from public.answers where id=target and question_id=parent_id and deleted_at is null for update;
    if not found then raise exception 'Content unavailable'; end if;
    if accepted=target and (decision='rejected' or edited) then perform relay_internal.accept(parent_id,null); end if;
    if edited then
      update public.reviews set invalidated_at=now() where answer_id=target and invalidated_at is null;
      perform relay_internal.reputation(answer_author,'review:'||target,'review',40,false);
    end if;
    update public.answers set body=coalesce(btrim(body_value),body),
      moderation_status=case when decision='edit' then moderation_status else decision end,updated_at=now() where id=target;
    perform relay_internal.refresh_question(parent_id);
  else
    update public.comments set body=coalesce(btrim(body_value),body),
      moderation_status=case when decision='edit' then moderation_status else decision end where id=target;
    if not found then raise exception 'Content unavailable'; end if;
  end if;
  insert into public.moderation_log(moderator_id,action,target_id,reason) values(actor_id,item||'_'||decision,target,btrim(reason_value));
end $$;

create function public.relay_admin_users(query_value text, role_value text, account_state text, page_value integer)
returns table(id uuid,email text,username text,display_name text,role text,suspended boolean,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.relay_is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  return query select u.id,u.email::text,p.username,p.display_name,coalesce(r.role,'user'),x.user_id is not null,u.created_at
  from auth.users u left join public.profiles p on p.id=u.id left join public.user_roles r on r.user_id=u.id
  left join relay_internal.restrictions x on x.user_id=u.id
  where (nullif(btrim(query_value),'') is null or strpos(lower(concat_ws(' ',u.email,p.username,p.display_name,u.id::text)),lower(left(btrim(query_value),150)))>0)
    and (role_value is null or coalesce(r.role,'user')=role_value)
    and (account_state is null or (account_state='suspended')=(x.user_id is not null))
  order by u.created_at desc,u.id limit 31 offset greatest(0,least(coalesce(page_value,0),1000))*30;
end $$;

create function public.relay_admin_user(target uuid, operation text, value_text text, reason_value text)
returns void language plpgsql security definer set search_path='' as $$
declare actor_id uuid := relay_internal.admin_actor();
begin
  if not exists(select 1 from auth.users where id=target) then raise exception 'Account unavailable'; end if;
  if coalesce(char_length(btrim(reason_value)),0) not between 5 and 2000 then raise exception 'Provide an audit reason'; end if;
  if operation in ('role','suspend','restore') and target=actor_id then raise exception 'You cannot change your own access'; end if;
  if operation='role' and value_text in ('user','guide','admin') then
    if value_text='user' then delete from public.user_roles where user_id=target;
    else insert into public.user_roles(user_id,role) values(target,value_text)
      on conflict(user_id) do update set role=excluded.role;
    end if;
  elsif operation='suspend' then
    insert into relay_internal.restrictions(user_id) values(target) on conflict do nothing;
  elsif operation='restore' then
    delete from relay_internal.restrictions where user_id=target;
  elsif operation in ('grant_badge','revoke_badge') and value_text in ('verified_student','senior_guide','top_contributor','founding_guide') then
    if not exists(select 1 from public.profiles where id=target) then raise exception 'This user has not created a profile'; end if;
    if operation='grant_badge' then
      insert into public.profile_badges(user_id,badge) values(target,value_text) on conflict do nothing;
    else delete from public.profile_badges where user_id=target and badge=value_text;
    end if;
  else raise exception 'Invalid account operation';
  end if;
  insert into public.moderation_log(moderator_id,action,target_id,reason)
    values(actor_id,'user_'||operation||case when operation in ('role','grant_badge','revoke_badge') then '_'||value_text else '' end,target,btrim(reason_value));
end $$;

create function public.relay_account_suspended() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from relay_internal.restrictions where user_id=auth.uid());
$$;

create function public.relay_submission_status()
returns table(kind text,status text,total bigint) language sql stable security definer set search_path='' as $$
  select s.kind,s.status,count(*) from (
    select 'Question'::text kind,moderation_status status from public.questions where author_id=auth.uid() and deleted_at is null
    union all select 'Answer',moderation_status from public.answers where author_id=auth.uid() and deleted_at is null
    union all select 'Comment',moderation_status from public.comments where author_id=auth.uid()
  ) s where s.status<>'approved' group by s.kind,s.status order by s.kind,s.status;
$$;

create function public.relay_admin_directory(item text, key_value text, operation text, name_value text, detail_value text, url_value text, body_value text)
returns void language plpgsql security definer set search_path='' as $$
declare actor_id uuid := relay_internal.admin_actor(); target uuid; changed integer;
begin
  if item is null or item not in ('university','resource','article') or operation is null or operation not in ('save','archive','restore')
    or coalesce(key_value,'') !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(key_value)>80 then raise exception 'Invalid directory entry'; end if;
  if operation='save' and (coalesce(length(btrim(name_value)),0) not between 2 and 150 or
    (item<>'article' and (coalesce(url_value,'') !~ '^https://[a-zA-Z0-9.-]+([/:?]|$)' or length(url_value)>2048 or url_value ~ '[[:space:][:cntrl:]@]'))
    or (item<>'article' and coalesce(length(btrim(detail_value)),0) not between 2 and 200)
    or (item='resource' and coalesce(length(btrim(body_value)),0) not between 3 and 2000)) then raise exception 'Check the title, details and HTTPS link'; end if;
  if item='university' then
    if operation='save' then
      insert into public.universities(slug,name,location,website) values(key_value,btrim(name_value),btrim(detail_value),url_value)
      on conflict(slug) do update set name=excluded.name,location=excluded.location,website=excluded.website returning id into target;
    else update public.universities set archived_at=case when operation='archive' then now() else null end where slug=key_value returning id into target;
    end if;
  elsif item='resource' then
    if operation='save' then
      insert into public.official_resources(slug,name,provider,url,description,checked_on)
        values(key_value,btrim(name_value),btrim(detail_value),url_value,btrim(body_value),current_date)
      on conflict(slug) do update set name=excluded.name,provider=excluded.provider,url=excluded.url,description=excluded.description,checked_on=current_date;
    else update public.official_resources set archived_at=case when operation='archive' then now() else null end where slug=key_value;
    end if;
  else
    if operation='save' then
      insert into public.knowledge_articles(slug,title,body) values(key_value,btrim(name_value),btrim(body_value))
      on conflict(slug) do update set title=excluded.title,body=excluded.body,updated_at=now();
    else update public.knowledge_articles set archived_at=case when operation='archive' then now() else null end,updated_at=now() where slug=key_value;
    end if;
  end if;
  get diagnostics changed=row_count;
  if changed=0 then raise exception 'Directory entry unavailable'; end if;
  insert into public.moderation_log(moderator_id,action,target_id,reason)
    values(actor_id,item||'_'||operation,coalesce(target,md5(item||':'||key_value)::uuid),key_value);
end $$;

create function relay_internal.bump_board() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if (old.moderation_status='approved' and old.hidden_at is null and old.deleted_at is null)
    is distinct from (new.moderation_status='approved' and new.hidden_at is null and new.deleted_at is null) then
    update public.board_updates set version=version+1 where id=1;
  end if;
  return null;
end $$;
create trigger questions_publication_changed after update of moderation_status,hidden_at,deleted_at on public.questions
  for each row execute function relay_internal.bump_board();

do $$
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') then
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='board_updates') then
      alter publication supabase_realtime add table public.board_updates;
    end if;
  end if;
end $$;

revoke execute on all functions in schema relay_internal from public, anon, authenticated;
do $$
declare fn regprocedure;
begin
  for fn in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('relay_is_admin','relay_admin_content','relay_admin_users','relay_admin_user','relay_account_suspended','relay_admin_directory','relay_submit_comment','relay_submission_status')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated',fn);
    execute format('grant execute on function %s to authenticated',fn);
  end loop;
end $$;
commit;
