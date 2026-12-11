begin;

alter table public.questions add column editorial boolean not null default false;
alter table public.answers add column editorial boolean not null default false;
alter table public.user_preferences add column founder_note_read_at timestamptz;

create table public.site_messages (
  id text primary key check (id='founder-welcome'),
  title text not null check (length(btrim(title)) between 5 and 100),
  body text not null check (length(btrim(body)) between 20 and 2000),
  updated_at timestamptz not null default now()
);
revoke all on public.site_messages from public, anon, authenticated;
grant select on public.site_messages to authenticated;
alter table public.site_messages enable row level security;
create policy site_messages_members on public.site_messages for select to authenticated using ((select auth.uid()) is not null);

insert into public.site_messages(id,title,body) values (
  'founder-welcome','A note from the founder',
  E'Welcome to CampusRelay. I created this space so you can find practical answers before arriving in Malaysia and get help after you land.\n\nStart with your campus and intake in the Question Board. Save a useful answer so you can find it again. When you ask, tell us what you have already checked and leave out personal details like passport numbers.\n\nIf a reply helped, mark it Helpful. If it solved your question, accept it so the next student can find it. For visa or university requirements, use the Official Resources links.\n\nGlad you are here,\nThe CampusRelay Founder'
);

create function public.relay_read_founder_note() returns void language plpgsql security definer set search_path='' as $$
declare member_id uuid := relay_internal.actor(true);
begin
  update public.user_preferences set founder_note_read_at=now() where user_id=member_id and founder_note_read_at is null;
end $$;

create function public.relay_admin_founder_note(title_value text, body_value text) returns void language plpgsql security definer set search_path='' as $$
declare admin_id uuid := relay_internal.admin_actor();
begin
  update public.site_messages set title=btrim(title_value),body=btrim(body_value),updated_at=now() where id='founder-welcome';
  insert into public.moderation_log(moderator_id,action,target_id,reason)
    values(admin_id,'founder_note_updated',md5('founder-welcome')::uuid,'Updated the member welcome message');
end $$;

create function public.relay_admin_overview() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.relay_is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  return jsonb_build_object(
    'members',(select count(*) from auth.users),
    'pending_questions',(select count(*) from public.questions where moderation_status='pending' and deleted_at is null),
    'pending_answers',(select count(*) from public.answers where moderation_status='pending' and deleted_at is null),
    'pending_comments',(select count(*) from public.comments where moderation_status='pending'),
    'open_reports',(select count(*) from public.reports where resolved_at is null),
    'starter_discussions',(select count(*) from public.questions where editorial and moderation_status='approved' and hidden_at is null and deleted_at is null)
  );
end $$;

create function public.relay_admin_publish_starters(entries jsonb) returns integer language plpgsql security definer set search_path='' as $$
declare
  admin_id uuid := relay_internal.admin_actor();
  entry record;
  question_id_value uuid;
  answer_id_value uuid;
  inserted integer := 0;
begin
  if jsonb_typeof(entries) is distinct from 'array' then raise exception 'Invalid starter content'; end if;
  if jsonb_array_length(entries) not between 1 and 40 then raise exception 'Invalid starter content'; end if;
  for entry in select * from jsonb_to_recordset(entries) as e(slug text, topic text, title text, question text, answer text, accepted boolean, source text)
  loop
    if coalesce(entry.slug,'') !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(entry.slug)>80
       or entry.source is not null and (entry.answer is null or entry.source !~ '^https://[a-zA-Z0-9.-]+([/:?]|$)' or entry.source ~ '[[:space:][:cntrl:]@]')
       or entry.accepted is true and entry.answer is null then raise exception 'Invalid starter content'; end if;
    insert into public.questions(title,slug,body,primary_topic,moderation_status,editorial)
      values(entry.title,'starter-'||entry.slug,entry.question,entry.topic,'approved',true)
      on conflict(slug) do nothing returning id into question_id_value;
    if question_id_value is null then continue; end if;
    insert into public.question_topics(question_id,topic_slug) values(question_id_value,entry.topic) on conflict do nothing;
    if entry.answer is not null then
      insert into public.answers(question_id,body,answer_type,moderation_status,editorial)
        values(question_id_value,entry.answer,'general_information','approved',true) returning id into answer_id_value;
      if entry.source is not null then insert into public.answer_sources(answer_id,url) values(answer_id_value,entry.source); end if;
      if entry.accepted is true then
        update public.questions set accepted_answer_id=answer_id_value where id=question_id_value;
      end if;
      perform relay_internal.refresh_question(question_id_value);
    end if;
    insert into public.moderation_log(moderator_id,action,target_id,reason)
      values(admin_id,'starter_published',question_id_value,'Published CampusRelay editorial starter discussion');
    inserted := inserted+1;
  end loop;
  if inserted>0 then update public.board_updates set version=version+1 where id=1; end if;
  return inserted;
end $$;

revoke execute on function public.relay_read_founder_note(), public.relay_admin_founder_note(text,text), public.relay_admin_overview(), public.relay_admin_publish_starters(jsonb) from public, anon, authenticated;
grant execute on function public.relay_read_founder_note(), public.relay_admin_founder_note(text,text), public.relay_admin_overview(), public.relay_admin_publish_starters(jsonb) to authenticated;

commit;
