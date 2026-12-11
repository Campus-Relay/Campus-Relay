
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import starterDiscussions from "../../content/starter-discussions.json";

const author = "10000000-0000-4000-8000-000000000001";
const guide = "10000000-0000-4000-8000-000000000002";
const moderator = "10000000-0000-4000-8000-000000000003";
const unconfirmed = "10000000-0000-4000-8000-000000000004";
let db: PGlite;
let campus: string;
let question: string;
let another: string;
let answer: string;
let report: string;

async function as<T>(id: string | null, callback: () => Promise<T>) {
  await db.exec(id ? "set role authenticated" : "set role anon");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id ?? ""]);
  try {
    return await callback();
  } finally {
    await db.exec("reset role");
  }
}

async function signup(id: string, username: string, mode = "both") {
  await as(id, () => db.query(
    "select public.relay_save_profile($1,$1,'',$2::uuid,$3,array['housing'],array['housing'],true,true,'English')",
    [username, campus, mode],
  ));
}

async function ask(title: string, user = author) {
  await as(user, () => db.query("select public.relay_create_question($1,$2,'housing',$3::uuid,'{}','English')",
    [title, "I am moving to Malaysia and would like to hear about your university experience.", campus]));
  const { rows } = await db.query<{ id: string }>("select id from public.questions where title=$1", [title]);
  return rows[0].id;
}

async function decide(target: string, type: string, decision = "approved", user = moderator) {
  return as(user, () => db.query("select public.relay_admin_content($1,$2,$3,null,null,'Test audit reason')", [target, type, decision]));
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key, email_confirmed_at timestamptz, email text, created_at timestamptz default now());
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
  `);
  const migrations = readdirSync("supabase/migrations").filter((path) => path.endsWith(".sql")).sort();
  for (const path of [...migrations.map((name) => "supabase/migrations/" + name), "supabase/seed.sql"]) {
    await db.exec(readFileSync(path, "utf8"));
  }
  const { rows } = await db.query<{ id: string }>("select id from public.universities where slug='inti'");
  campus = rows[0].id;
  await db.query("insert into auth.users (id,email_confirmed_at,email) values ($1,now(),'author@example.test'),($2,now(),'guide@example.test'),($3,now(),'admin@example.test'),($4,null,'unconfirmed@example.test')", [author, guide, moderator, unconfirmed]);
  await signup(author, "student_one", "explorer");
  await signup(guide, "student_two");
  await signup(moderator, "moderator_one", "explorer");
  await db.query("insert into public.user_roles values ($1,'admin'),($2,'guide')", [moderator, guide]);
});

afterAll(async () => { await db?.close(); });

describe("real SQL migration, data integrity and RLS", () => {
  it("exposes resource categories but reserves category changes for admins", async () => {
    const resources = () => db.query("select category, count(*)::int as total from public.official_resources group by category order by category");
    expect((await as(null, resources)).rows).toEqual([
      { category: "housing", total: 5 }, { category: "transport", total: 5 }, { category: "visas", total: 6 },
    ]);
    const write = () => db.query("select public.relay_admin_save_resource('example-resource','Example Resource','Provider','https://example.org/resource','Directory test description','housing')");
    await expect(as(author, write)).rejects.toThrow(/Administrator access required/);
    await as(moderator, write);
    const row = await as(null, () => db.query("select category from public.official_resources where slug='example-resource'"));
    expect(row.rows).toEqual([{ category: "housing" }]);
  });

  it("caches one university generation, keeps old data on a failed refresh and hides archived reports", async () => {
    const claim = (refresh: boolean) => db.query<{ token: string | null }>(
      "select public.relay_claim_university_report($1,$2) as token", [campus, refresh],
    );
    const finish = (token: string, overview: string | null, report: object | null) => db.query<{ saved: boolean }>(
      "select public.relay_finish_university_report($1,$2,$3,$4::jsonb) as saved",
      [campus, token, overview, report ? JSON.stringify(report) : null],
    );
    await expect(as(author, () => claim(false))).rejects.toThrow(/permission denied/);
    const token = (await claim(false)).rows[0].token!;
    expect(token).toBeTruthy();
    expect((await claim(false)).rows[0].token).toBeNull();
    expect((await claim(true)).rows[0].token).toBeNull();
    const overview = "The campus offers practical options for international students.";
    const report = { admissions: "Review the admissions source for programme requirements.", courses: "Compare the named course options before you shortlist.", campusLife: "Compare how long it takes to reach campus from available housing." };
    expect((await finish(unconfirmed, overview, report)).rows).toEqual([{ saved: false }]);
    expect((await finish(token, overview, report)).rows).toEqual([{ saved: true }]);
    const read = () => db.query("select overview,report from public.university_ai_reports where university_id=$1", [campus]);
    expect((await as(null, read)).rows).toEqual([{ overview, report }]);
    await expect(as(null, () => db.query("select generation_token from public.university_ai_reports"))).rejects.toThrow(/permission denied/);
    expect((await claim(false)).rows[0].token).toBeNull();
    const refresh = (await claim(true)).rows[0].token!;
    expect((await finish(refresh, null, null)).rows).toEqual([{ saved: true }]);
    expect((await as(null, read)).rows).toEqual([{ overview, report }]);
    await db.query("update public.universities set archived_at=now() where id=$1", [campus]);
    expect((await as(null, read)).rows).toEqual([]);
    await db.query("update public.universities set archived_at=null where id=$1", [campus]);
  });

  it("creates a public open question and notifies the best eligible guide exactly once", async () => {
    question = await ask("Where can I find housing near campus?");
    another = await ask("Where can students find campus transport?");
    expect((await as(author, () => db.query("select id from public.questions"))).rows).toEqual([]);
    expect((await as(moderator, () => db.query("select id from public.questions"))).rows).toHaveLength(2);
    expect((await as(moderator, () => db.query("select id from public.relay_search(null,null,null,null,'newest',0)"))).rows).toEqual([]);
    expect((await as(guide, () => db.query("select id from public.notifications"))).rows).toEqual([]);
    await expect(decide(question, "question", "approved", guide)).rejects.toThrow(/Administrator access required/);
    await decide(question, "question");
    await decide(question, "question");
    await decide(another, "question");
    const result = await as(null, () => db.query("select id,status from public.relay_search('housing',null,null,null,'newest',0)"));
    expect(result.rows).toEqual([{ id: question, status: "open" }]);
    const inbox = await as(guide, () => db.query("select question_id from public.notifications where question_id=$1", [question]));
    expect(inbox.rows).toEqual([{ question_id: question }]);
    expect((await as(author, () => db.query("select * from public.notifications"))).rows).toEqual([]);
    await expect(as(null, () => db.query("select * from public.notifications"))).rejects.toThrow(/permission denied/);
  });

  it("requires confirmation and prevents direct writes by ordinary members", async () => {
    await expect(signup(unconfirmed, "awaiting_email")).rejects.toThrow(/Verify your email/);
    await expect(as(guide, () => db.query("update public.questions set moderation_status='approved' where id=$1", [question]))).rejects.toThrow(/permission denied/);
    await expect(as(guide, () => db.query("insert into public.user_roles values ($1,'admin')", [guide]))).rejects.toThrow(/permission denied/);
    await expect(as(guide, () => db.query("update public.profiles set display_name='Different name' where id=$1", [author]))).rejects.toThrow(/permission denied/);
    const preferences = await as(author, () => db.query("select user_id from public.user_preferences"));
    expect(preferences.rows).toEqual([{ user_id: author }]);
  });

  it("opens a discussion when a second student answers and restricts acceptance to the owner and correct question", async () => {
    const { rows } = await as(guide, () => db.query<{ id: string }>(
      "select public.relay_save_answer($1,null,$2,'policy_claim',array['https://www.imi.gov.my/']) as id",
      [question, "Try asking the international student office about the current housing options."],
    ));
    answer = rows[0].id;
    expect((await as(null, () => db.query("select id from public.answers"))).rows).toEqual([]);
    expect((await as(null, () => db.query("select url from public.answer_sources"))).rows).toEqual([]);
    await decide(answer, "answer");
    const status = () => db.query("select status,answer_count from public.questions where id=$1", [question]);
    expect((await status()).rows).toEqual([{ status: "discussion", answer_count: 1 }]);
    await expect(as(guide, () => db.query("select public.relay_accept($1,$2)", [question, answer]))).rejects.toThrow(/Only the question author/);
    await expect(as(author, () => db.query("select public.relay_accept($1,$2)", [another, answer]))).rejects.toThrow(/Choose a visible answer/);
    await as(author, () => db.query("select public.relay_accept($1,$2)", [question, answer]));
    expect((await status()).rows).toEqual([{ status: "resolved", answer_count: 1 }]);
  });

  it("prevents duplicate awards and reverses vote and acceptance awards", async () => {
    const totals = () => as(guide, () => db.query("select sum(points)::int as xp from public.reputation_events"));
    expect((await totals()).rows).toEqual([{ xp: 35 }]);
    await expect(as(guide, () => db.query("select public.relay_vote($1,$2,true)", [question, answer]))).rejects.toThrow(/cannot vote on your own/);
    for (let repeat = 0; repeat < 2; repeat++) {
      await as(author, () => db.query("select public.relay_vote($1,$2,true)", [question, answer]));
    }
    expect((await totals()).rows).toEqual([{ xp: 38 }]);
    expect((await as(author, () => db.query("select count(*)::int as n from public.answer_votes"))).rows).toEqual([{ n: 1 }]);
    expect((await as(guide, () => db.query("select * from public.answer_votes"))).rows).toEqual([]);
    await as(author, () => db.query("select public.relay_vote($1,$2,false)", [question, answer]));
    await as(author, () => db.query("select public.relay_accept($1,null)", [question]));
    expect((await totals()).rows).toEqual([{ xp: 0 }]);
    expect((await as(guide, () => db.query("select count(*)::int as n from public.reputation_events"))).rows).toEqual([{ n: 6 }]);
    expect((await db.query("select status from public.questions where id=$1", [question])).rows).toEqual([{ status: "discussion" }]);
  });

  it("keeps bookmarks and reports private and restricts moderation to the assigned moderator", async () => {
    await as(author, () => db.query("select public.relay_bookmark($1,true)", [question]));
    expect((await as(guide, () => db.query("select * from public.bookmarks"))).rows).toEqual([]);
    await as(author, () => db.query("select public.relay_report($1,$2,'misleading_information','Please review.')", [question, answer]));
    expect((await as(author, () => db.query("select * from public.reports"))).rows).toEqual([]);
    const reportRows = await as(moderator, () => db.query<{ id: string }>("select id from public.reports"));
    report = reportRows.rows[0].id;
    await expect(as(guide, () => db.query("select public.relay_moderate($1,'hide','Should not be authorized')", [report]))).rejects.toThrow(/Moderator access required/);
    await as(moderator, () => db.query("select public.relay_moderate($1,'hide','Needs investigation')", [report]));
    expect((await as(null, () => db.query("select * from public.answers"))).rows).toEqual([]);
    expect((await as(null, () => db.query("select * from public.answer_sources"))).rows).toEqual([]);
    expect((await as(null, () => db.query("select status,answer_count from public.questions where id=$1", [question]))).rows)
      .toEqual([{ status: "open", answer_count: 0 }]);
    await as(moderator, () => db.query("select public.relay_moderate($1,'restore','Reviewed and restored')", [report]));
    expect((await as(null, () => db.query("select status from public.questions where id=$1", [question]))).rows)
      .toEqual([{ status: "discussion" }]);
  });

  it("derives public review badges and reverses review XP after a material edit", async () => {
    await as(moderator, () => db.query("select public.relay_review($1,'verified','Original link checked',now()+interval '90 days')", [answer]));
    expect((await as(null, () => db.query("select result from public.reviews"))).rows).toEqual([{ result: "verified" }]);
    await as(guide, () => db.query("select public.relay_save_answer($1,$2,$3,'policy_claim',array['https://www.imi.gov.my/'])", [question, answer, "I spoke with the international student office about current housing options."]));
    expect((await as(null, () => db.query("select result from public.reviews"))).rows).toEqual([]);
    expect((await as(null, () => db.query("select id from public.answers"))).rows).toEqual([]);
    expect((await as(guide, () => db.query("select sum(points)::int as xp from public.reputation_events"))).rows).toEqual([{ xp: 0 }]);
  });

  it("pre-moderates comments and invalidates the board when publication changes", async () => {
    const { rows } = await as(author, () => db.query<{ id: string }>("select public.relay_submit_comment($1,null,'Do you have any other tips?') as id", [question]));
    const comment = rows[0].id;
    expect((await as(author, () => db.query("select id from public.comments"))).rows).toEqual([]);
    await decide(comment, "comment");
    expect((await as(null, () => db.query("select id from public.comments"))).rows).toEqual([{ id: comment }]);
    const before = await as(null, () => db.query<{ version: number }>("select version::int as version from public.board_updates"));
    await decide(question, "question", "rejected");
    expect((await as(null, () => db.query("select id from public.comments"))).rows).toEqual([]);
    const after = await as(null, () => db.query<{ version: number }>("select version::int as version from public.board_updates"));
    expect(after.rows[0].version).toBe(before.rows[0].version + 1);
    await decide(question, "question");
  });

  it("protects the user directory, roles, suspension, badges, and directory mutations", async () => {
    await expect(as(guide, () => db.query("select * from public.relay_admin_users(null,null,null,0)"))).rejects.toThrow(/Administrator access required/);
    const users = await as(moderator, () => db.query("select id from public.relay_admin_users('unconfirmed',null,null,0)"));
    expect(users.rows).toEqual([{ id: unconfirmed }]);
    await as(moderator, () => db.query("select public.relay_admin_user($1,'grant_badge','verified_student','Student verified')", [guide]));
    expect((await as(null, () => db.query("select badge from public.profile_badges"))).rows).toEqual([{ badge: "verified_student" }]);
    await expect(as(guide, () => db.query("select public.relay_admin_user($1,'role','admin','Should fail')", [guide]))).rejects.toThrow(/Administrator access required/);
    await expect(as(moderator, () => db.query("select public.relay_admin_user($1,'role','user','Should fail')", [moderator]))).rejects.toThrow(/own access/);
    await as(moderator, () => db.query("select public.relay_admin_user($1,'suspend','','Test suspension')", [guide]));
    await expect(ask("This suspended user should not post", guide)).rejects.toThrow(/account is restricted/);
    await as(moderator, () => db.query("select public.relay_admin_user($1,'restore','','Test restoration')", [guide]));
    await as(moderator, () => db.query("select public.relay_admin_directory('article','housing-guide','save','Housing at Campus','','','This is a test guide to housing.')"));
    expect((await as(null, () => db.query("select slug from public.knowledge_articles"))).rows).toEqual([{ slug: "housing-guide" }]);
    await as(moderator, () => db.query("select public.relay_admin_directory('article','housing-guide','archive','','','','')"));
    expect((await as(null, () => db.query("select slug from public.knowledge_articles"))).rows).toEqual([]);
  });

  it("uses helpful votes and verified badges to rank answers, then pins an accepted answer", async () => {
    await decide(answer, "answer");
    const { rows } = await as(moderator, () => db.query<{ id: string }>(
      "select public.relay_save_answer($1,null,'An alternate answer for campus housing.','personal_experience','{}') as id", [question],
    ));
    const other = rows[0].id;
    const ranked = (order: string) => as(null, () => db.query("select id from public.relay_ranked_answers($1,$2,0)", [question, order]));
    expect((await ranked("recommended")).rows).toEqual([{ id: answer }]);
    await decide(other, "answer");
    expect((await ranked("recommended")).rows).toEqual([{ id: answer }, { id: other }]);
    await as(author, () => db.query("select public.relay_vote($1,$2,true)", [question, other]));
    expect((await ranked("recommended")).rows[0]).toEqual({ id: other });
    await as(moderator, () => db.query("select public.relay_accept($1,$2)", [question, answer]));
    expect((await ranked("recommended")).rows[0]).toEqual({ id: answer });
    expect((await ranked("newest")).rows[0]).toEqual({ id: answer });
    const board = await as(null, () => db.query("select username, points::int as points from public.relay_leaderboard(false,null)"));
    expect(board.rows).toEqual([{ username: "student_two", points: 35 }, { username: "moderator_one", points: 3 }]);
    const zero = await as(author, () => db.query("select username, points::int as points from public.relay_leaderboard(false,'student_one')"));
    expect(zero.rows).toEqual([{ username: "student_one", points: 0 }]);
  });

  it("enforces RLS on every exposed table and audits confirmed account deletion", async () => {
    const security = await db.query("select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity");
    expect(security.rows).toEqual([]);
    const deleteAccount = (account: string, confirmation: string, acting = moderator) => as(acting, () =>
      db.query("select public.relay_admin_delete_user($1,$2,'Review confirmed for fixture')", [account, confirmation]));
    await expect(deleteAccount(guide, guide, author)).rejects.toThrow(/Administrator access required/);
    await expect(deleteAccount(guide, "incorrect")).rejects.toThrow(/exact account/);
    await expect(deleteAccount(moderator, moderator)).rejects.toThrow(/must be demoted/);
    await as(guide, () => db.query("select public.relay_vote($1,null,true)", [question]));
    await deleteAccount(guide, guide);
    const rows = await db.query("select q.helpful_count, a.author_id from public.questions q join public.answers a on a.question_id=q.id where q.id=$1 and a.id=$2", [question,answer]);
    expect(rows.rows).toEqual([{ helpful_count: 0, author_id: null }]);
    expect((await as(moderator, () => db.query("select action from public.moderation_log where target_id=$1 and action='user_deleted'", [guide]))).rows).toHaveLength(1);
    await expect(ask("A deleted account cannot keep posting", guide)).rejects.toThrow(/Verify your email/);
  });

  it("lets visitors post an anonymous question that expires after one day", async () => {
    const fingerprint = "a".repeat(64);
    const askAnonymous = (title: string) => as(null, () => db.query<{ slug: string }>(
      "select public.relay_create_anonymous_question($1,$2,'housing',$3::uuid,'{visas}','English',$4) as slug",
      [title, "I arrive next month and want to know which documents a Malaysian bank usually asks for.", campus, fingerprint],
    ));
    const created = await askAnonymous("How do I open a bank account after arrival?");
    const anonymous = await db.query("select id,author_id,anonymous,moderation_status,"
      + "expires_at between now()+interval '23 hours' and now()+interval '25 hours' as one_day from public.questions where slug=$1",
      [created.rows[0].slug]);
    expect(anonymous.rows).toEqual([{
      id: expect.any(String), author_id: null, anonymous: true, moderation_status: "pending", one_day: true,
    }]);
    const anonymousId = (anonymous.rows[0] as { id: string }).id;
    expect((await as(null, () => db.query("select id from public.relay_search('bank account',null,null,null,'newest',0)"))).rows).toEqual([]);
    await decide(anonymousId, "question");
    expect((await as(null, () => db.query("select id from public.relay_search('bank account',null,null,null,'newest',0)"))).rows)
      .toEqual([{ id: anonymousId }]);
    await askAnonymous("Where can a new student open a bank account?");
    await expect(askAnonymous("Is a student bank account free to open?")).rejects.toThrow(/Rate limit reached/);
    const reply = await as(author, () => db.query<{ id: string }>(
      "select public.relay_save_answer($1,null,$2,'general_information','{}') as id",
      [anonymousId, "The international office can give you a letter for the bank."]));
    expect(reply.rows).toHaveLength(1);
    expect((await as(null, () => db.query("select id from public.answers where question_id=$1", [anonymousId]))).rows).toEqual([]);
    await decide(reply.rows[0].id, "answer");
    expect((await as(null, () => db.query("select id from public.answers where question_id=$1", [anonymousId]))).rows).toEqual([{ id: reply.rows[0].id }]);
    await db.query("update public.questions set created_at=now()-interval '2 days', expires_at=now()-interval '1 day' where anonymous");
    expect((await as(null, () => db.query("select id from public.questions where id=$1", [anonymousId]))).rows).toEqual([]);
    expect((await as(null, () => db.query("select id from public.relay_search('bank account',null,null,null,'newest',0)"))).rows).toEqual([]);
  });

  it("publishes a complete editorial collection only once and restricts the welcome controls", async () => {
    const publish = (user: string) => as(user, () => db.query(
      "select public.relay_admin_publish_starters($1::jsonb) as published", [JSON.stringify(starterDiscussions)],
    ));
    await expect(publish(author)).rejects.toThrow(/Administrator access required/);
    expect((await publish(moderator)).rows).toEqual([{ published: 28 }]);
    expect((await publish(moderator)).rows).toEqual([{ published: 0 }]);
    const starters = await as(null, () => db.query(
      "select status,count(*)::int as total,sum(answer_count)::int as answers from public.questions where editorial group by status order by status",
    ));
    expect(starters.rows).toEqual([
      { status: "discussion", total: 12, answers: 12 },
      { status: "open", total: 4, answers: 0 },
      { status: "resolved", total: 12, answers: 12 },
    ]);
    const welcome = () => db.query("select title from public.site_messages where id='founder-welcome'");
    await expect(as(null, welcome)).rejects.toThrow(/permission denied/);
    expect((await as(author, welcome)).rows).toEqual([{ title: "A note from the founder" }]);
    await expect(as(author, () => db.query("select public.relay_admin_founder_note('Unauthorized edit','This member is not an administrator.')"))).rejects.toThrow(/Administrator access required/);
    await as(author, () => db.query("select public.relay_read_founder_note()"));
    expect((await db.query("select founder_note_read_at is not null as seen from public.user_preferences where user_id=$1", [author])).rows).toEqual([{ seen: true }]);
  });

  it("restricts system moderation and matching RPCs from public roles and runs AI follow-up flow", async () => {
    const freshGuide = "10000000-0000-4000-8000-000000000005";
    await db.query("insert into auth.users (id,email_confirmed_at,email) values ($1,now(),'fresh-guide@example.test')", [freshGuide]);
    await signup(freshGuide, "guide_three");
    await db.query("insert into public.user_roles values ($1,'guide')", [freshGuide]);
    await db.query("update public.profiles set university_id=null where id=$1", [freshGuide]);
    await db.query("update public.user_preferences set active_at=now()-interval '8 days',language=null where user_id=$1", [freshGuide]);

    const aiQuestion = await ask("How early should I apply for campus housing before intake?");
    await expect(as(null, () => db.query(
      "select public.relay_system_moderate($1,'question','approved','Automated check passed',true)", [aiQuestion],
    ))).rejects.toThrow(/permission denied/);
    await expect(as(author, () => db.query(
      "select public.relay_system_moderate($1,'question','approved','Automated check passed',true)", [aiQuestion],
    ))).rejects.toThrow(/permission denied/);
    await expect(as(freshGuide, () => db.query(
      "select public.relay_system_match_candidates($1,3,false)", [aiQuestion],
    ))).rejects.toThrow(/permission denied/);
    await expect(as(freshGuide, () => db.query(
      "select public.relay_system_notify_guides($1,array[$2]::uuid[],'matched_question',false)", [aiQuestion, freshGuide],
    ))).rejects.toThrow(/permission denied/);
    await expect(as(freshGuide, () => db.query(
      "select * from public.relay_system_pending_followups()",
    ))).rejects.toThrow(/permission denied/);

    const modRes = await db.query<{ relay_system_moderate: boolean }>(
      "select public.relay_system_moderate($1,'question','approved','[AI Auto-Moderation] Clear housing question',true)",
      [aiQuestion],
    );
    expect(modRes.rows[0].relay_system_moderate).toBe(true);

    const logRes = await db.query<{ action: string }>(
      "select action from public.moderation_log where target_id=$1 and action='ai_question_approved'",
      [aiQuestion],
    );
    expect(logRes.rows).toHaveLength(1);

    const candidates = await db.query<{ payload: { slots: number; candidates: Array<{ user_id: string }> } }>(
      "select public.relay_system_match_candidates($1,3,false) as payload",
      [aiQuestion],
    );
    expect(candidates.rows[0].payload.slots).toBe(3);
    expect(candidates.rows[0].payload.candidates.some((c) => c.user_id === freshGuide)).toBe(true);

    const notified = await db.query<{ user_id: string; email: string }>(
      "select user_id,email from public.relay_system_notify_guides($1,array[$2]::uuid[],'matched_question',false)",
      [aiQuestion, freshGuide],
    );
    expect(notified.rows).toEqual([{ user_id: freshGuide, email: "fresh-guide@example.test" }]);

    // Re-notifying for the same kind is idempotent.
    const duplicate = await db.query(
      "select user_id from public.relay_system_notify_guides($1,array[$2]::uuid[],'matched_question',false)",
      [aiQuestion, freshGuide],
    );
    expect(duplicate.rows).toEqual([]);

    // Age question & match notification by 8 hours so it qualifies for a follow-up reminder.
    await db.query("update public.questions set created_at=now()-interval '8 hours' where id=$1", [aiQuestion]);
    await db.query(
      "update public.notifications set created_at=now()-interval '8 hours' where question_id=$1 and recipient_id=$2",
      [aiQuestion, freshGuide],
    );

    const followups = await db.query<{ question_id: string; remind_guides: Array<{ user_id: string }> }>(
      "select question_id,remind_guides from public.relay_system_pending_followups() where question_id=$1",
      [aiQuestion],
    );
    expect(followups.rows).toHaveLength(1);
    expect(followups.rows[0].remind_guides.some((g) => g.user_id === freshGuide)).toBe(true);

    const reminded = await db.query<{ user_id: string }>(
      "select user_id from public.relay_system_notify_guides($1,array[$2]::uuid[],'match_followup',false)",
      [aiQuestion, freshGuide],
    );
    expect(reminded.rows).toEqual([{ user_id: freshGuide }]);
  });

  it("applies an AI verdict only to the text that was actually reviewed", async () => {
    const target = await ask("Can an edited question inherit an old verdict?");
    const original = (await db.query<{ title: string; body: string }>("select title,body from public.questions where id=$1", [target])).rows[0];
    const revise = "I revised the question while the moderation provider was checking it.";
    await as(author, () => db.query("select public.relay_edit_question($1,$2,$3)", [target, original.title, revise]));
    const apply = (content: object) => db.query(
      "select public.relay_system_apply_verdict($1,'question','approved','Reviewed by the moderation provider',$2::jsonb) as applied",
      [target, JSON.stringify(content)],
    );
    await expect(as(author, () => apply(original))).rejects.toThrow(/permission denied/);
    expect((await apply(original)).rows).toEqual([{ applied: false }]);
    expect((await apply({ ...original, body: revise })).rows).toEqual([{ applied: true }]);
  });
});
