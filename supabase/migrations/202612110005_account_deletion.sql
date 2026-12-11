begin;

create index question_votes_by_voter on public.question_votes(user_id,question_id);
create index answer_votes_by_voter on public.answer_votes(user_id,answer_id);

create function public.relay_admin_delete_user(target uuid, confirmation text, reason_value text)
returns void language plpgsql security definer set search_path='' as $$
declare
  actor_id uuid := relay_internal.admin_actor();
  affected_question uuid;
  vote record;
begin
  if target is null or confirmation is distinct from target::text
    or coalesce(length(btrim(reason_value)),0) not between 5 and 2000 then
    raise exception 'Confirm the exact account and provide an audit reason';
  end if;
  if target=actor_id or exists(select 1 from public.user_roles where user_id=target and role='admin') then
    raise exception 'Administrator accounts must be demoted before deletion';
  end if;
  perform 1 from auth.users where id=target for update;
  if not found then raise exception 'Account unavailable'; end if;
  perform 1 from public.profiles where id=target for update;

  -- Keep counters and reputation in the same transaction as Auth deletion.
  for affected_question in
    select q.id from public.questions q where q.id in (
      select question_id from public.question_votes where user_id=target
      union select a.question_id from public.answer_votes v join public.answers a on a.id=v.answer_id where v.user_id=target
    ) order by q.id for update
  loop
    delete from public.question_votes where user_id=target and question_id=affected_question;
    if found then
      update public.questions set helpful_count=greatest(0,helpful_count-1) where id=affected_question returning author_id into vote;
      perform relay_internal.reputation(vote.author_id,'vote:q:'||affected_question||':'||target,'vote',3,false);
    end if;
    for vote in
      select a.id,a.author_id from public.answers a join public.answer_votes v on v.answer_id=a.id
      where a.question_id=affected_question and v.user_id=target order by a.id for update of a
    loop
      delete from public.answer_votes where user_id=target and answer_id=vote.id;
      if found then
        update public.answers set helpful_count=greatest(0,helpful_count-1) where id=vote.id;
        perform relay_internal.reputation(vote.author_id,'vote:a:'||vote.id||':'||target,'vote',3,false);
      end if;
    end loop;
  end loop;

  delete from auth.users where id=target;
  insert into public.moderation_log(moderator_id,action,target_id,reason)
    values(actor_id,'user_deleted',target,btrim(reason_value));
end $$;

revoke execute on function public.relay_admin_delete_user(uuid,text,text) from public, anon, authenticated;
grant execute on function public.relay_admin_delete_user(uuid,text,text) to authenticated;
commit;
