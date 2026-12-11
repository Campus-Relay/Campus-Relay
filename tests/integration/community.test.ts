
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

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

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key, email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
  `);
  for (const path of ["supabase/migrations/202612110001_community.sql", "supabase/migrations/202612110002_realtime.sql", "supabase/seed.sql"]) {
    await db.exec(readFileSync(path, "utf8"));
  }
  const { rows } = await db.query<{ id: string }>("select id from public.universities where slug='inti'");
  campus = rows[0].id;
  await db.query("insert into auth.users values ($1,now()),($2,now()),($3,now()),($4,null)", [author, guide, moderator, unconfirmed]);
  await signup(author, "student_one", "explorer");
  await signup(guide, "student_two");
  await signup(moderator, "moderator_one", "explorer");
  await db.query("insert into public.user_roles values ($1,'moderator')", [moderator]);
});

afterAll(async () => { await db?.close(); });

describe("real SQL migration, data integrity and RLS", () => {
  it("creates a public open question and notifies the best eligible guide exactly once", async () => {
    question = await ask("Where can I find housing near campus?");
    another = await ask("Where can students find campus transport?");
    const result = await as(null, () => db.query("select id,status from public.relay_search('housing',null,null,null,'newest',0)"));
    expect(result.rows).toEqual([{ id: question, status: "open" }]);
    const inbox = await as(guide, () => db.query("select question_id from public.notifications where question_id=$1", [question]));
    expect(inbox.rows).toEqual([{ question_id: question }]);
    expect((await as(author, () => db.query("select * from public.notifications"))).rows).toEqual([]);
    await expect(as(null, () => db.query("select * from public.notifications"))).rejects.toThrow(/permission denied/);
  });

  it("requires confirmation and prevents direct writes by ordinary members", async () => {
    await expect(signup(unconfirmed, "awaiting_email")).rejects.toThrow(/Verify your email/);
    await expect(as(guide, () => db.query("update public.questions set status='resolved' where id=$1", [question]))).rejects.toThrow(/permission denied/);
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
    expect((await as(guide, () => db.query("select sum(points)::int as xp from public.reputation_events"))).rows).toEqual([{ xp: 0 }]);
  });
});
