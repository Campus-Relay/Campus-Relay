import Link from "next/link";
import { Bell, Bookmark, Plus, Settings } from "lucide-react";
import { Empty, PageHeading, QuestionCard, SectionHeading } from "@/components/shared";
import { FounderNote } from "@/components/founder-note";
import { buttonVariants } from "@/components/ui/button";
import { requireMember } from "@/lib/access";
import { rank, relativeDate } from "@/lib/community";
import { answerFields, directory, one, ownProfile, questionFields, searchQuestions, type Answer, type Question, type SearchParams } from "@/lib/data";

export const metadata = { title: "Dashboard", robots: { index: false, follow: false } };
export default async function Dashboard({ searchParams }: { searchParams: SearchParams }) {
  const { db, id } = await requireMember("/dashboard");
  const [profile, params] = await Promise.all([ownProfile(), searchParams]);
  const [universities, open, questions, answers, matches, points, submissions] = await Promise.all([
    directory(), searchQuestions({ status: "open" }),
    db.from("questions").select(questionFields).eq("author_id", id).eq("moderation_status", "approved").is("hidden_at", null).is("deleted_at", null).order("created_at", { ascending: false }).limit(6),
    db.from("answers").select(answerFields).eq("author_id", id).eq("moderation_status", "approved").is("hidden_at", null).is("deleted_at", null).order("created_at", { ascending: false }).limit(6),
    db.from("notifications").select("id,question_id").eq("kind", "matched_question").eq("recipient_id", id).order("created_at", { ascending: false }).limit(6),
    db.rpc("relay_leaderboard", { recent: false, username_value: profile?.username }),
    db.rpc("relay_submission_status"),
  ]);
  const matchIds = (matches.data ?? []).map(({ question_id }) => question_id);
  const answerIds = (answers.data ?? []).map(({ question_id }) => question_id);
  const related = [...new Set([...matchIds, ...answerIds])];
  const { data: relatedQuestions } = related.length ? await db.from("questions").select(questionFields).in("id", related).eq("moderation_status", "approved").is("hidden_at", null).is("deleted_at", null) : { data: [] };
  const relatedById = new Map((relatedQuestions ?? []).map((question) => [question.id, question as Question]));
  const matchedQuestions = matchIds.map((key) => relatedById.get(key)).filter((question): question is Question => !!question);
  const myAnswers = (answers.data as Answer[] ?? []).filter((answer) => relatedById.has(answer.question_id));
  const xp = Number(points.data?.[0]?.points ?? 0);
  return <>
    <PageHeading title={profile ? "Hi, " + profile.display_name : "Your dashboard"} description="See your questions, answers and matches."><Link href="/ask" className={buttonVariants()}><Plus size={16} /> Ask a question</Link></PageHeading>
    <FounderNote db={db} id={id} />
    {["question", "edit"].includes(one(params.submitted)) && <p className="notice">Your submission is pending review. It will appear on the board once approved.</p>}
    {one(params.submitted) === "rejected" && <p className="notice error">Your submission was not approved automatically. Please review our community guidelines and try again without spam or sensitive personal details.</p>}
    <div className="card panel dashboard-overview"><div className="dashboard-reputation"><span className="badge">{rank(xp)}</span><h2>{xp} XP</h2><p className="muted">Your CampusRelay reputation</p></div><div className="row-actions">
      <Link className={buttonVariants({ variant: "outline", size: "sm" })} href="/notifications"><Bell size={15} /> Notifications</Link>
      <Link className={buttonVariants({ variant: "outline", size: "sm" })} href="/saved"><Bookmark size={15} /> Saved questions</Link>
      <Link className={buttonVariants({ variant: "outline", size: "sm" })} href="/settings"><Settings size={15} /> Settings</Link>
    </div></div>
    {submissions.data?.length > 0 && <section className="subsection card panel"><SectionHeading title="Submission status" />
      <ul>{(submissions.data as { kind: string; status: string; total: number }[]).map((entry) =>
        <li key={entry.kind + entry.status}>{entry.kind}{Number(entry.total) === 1 ? "" : "s"} {entry.status === "pending" ? "awaiting review" : "rejected"} · {entry.total}</li>
      )}</ul></section>}
    <section className="subsection dashboard-section"><SectionHeading title="Matched to you" />{matchedQuestions.length ? <div className="grid-3 list-grid">{matchedQuestions.map((question) => <QuestionCard key={question.id} question={question} universities={universities} matched />)}</div> : <Empty title="No matches yet" description="Check your expertise and notification preferences in account settings." compact />}</section>
    <section className="subsection dashboard-section"><SectionHeading title="My questions" />{questions.data?.length ? <div className="grid-3 list-grid">{(questions.data as Question[]).map((question) => <QuestionCard key={question.id} question={question} universities={universities} />)}</div> : <Empty title="You haven’t posted a question yet" href="/ask" action="Ask a question" compact />}</section>
    <section className="subsection dashboard-section"><SectionHeading title="My answers" />{myAnswers.length ? <div className="stack">{myAnswers.map((answer) => <Link className="card list-row" key={answer.id} href={"/q/" + relatedById.get(answer.question_id)!.slug + "#answer-" + answer.id}>{answer.body.slice(0, 160)}<time className="muted" dateTime={answer.created_at}>{relativeDate(answer.created_at)}</time></Link>)}</div> : <Empty title="You haven’t posted an answer yet" compact />}</section>
    <section className="subsection dashboard-section"><SectionHeading title="Questions needing answers" href="/board?status=open" action="View open questions" />{open.items.length ? <div className="grid-3 list-grid">{open.items.slice(0, 3).map((question) => <QuestionCard key={question.id} question={question} universities={universities} />)}</div> : <Empty title={open.unavailable ? "Open questions are unavailable" : "No open questions right now"} compact />}</section>
  </>;
}
