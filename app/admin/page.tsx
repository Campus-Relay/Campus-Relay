import Link from "next/link";
import { notFound } from "next/navigation";
import { moderate } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Empty, PageHeading, SectionHeading } from "@/components/shared";
import { requireMember } from "@/lib/access";
import { reportReasons } from "@/lib/catalog";
import { dateLabel } from "@/lib/community";

export const metadata = { title: "Moderation", robots: { index: false, follow: false } };
export default async function Admin() {
  const { db } = await requireMember("/admin");
  const moderator = await db.rpc("relay_is_moderator");
  if (!moderator.data) notFound();
  const [reports, history, candidates] = await Promise.all([
    db.from("reports").select("*").order("resolved_at", { nullsFirst: true }).order("created_at", { ascending: false }).limit(50),
    db.from("moderation_log").select("id,action,target_id,reason,created_at").order("created_at", { ascending: false }).limit(30),
    db.from("answers").select("id,body,question_id").eq("answer_type", "policy_claim").is("hidden_at", null).is("deleted_at", null).order("created_at", { ascending: false }).limit(20),
  ]);
  if (reports.error || history.error || candidates.error) throw new Error("Could not load moderation queue");
  const questionIds = [...new Set([...reports.data, ...candidates.data].map(({ question_id }) => question_id))];
  const answerIds = [...new Set([...reports.data.map(({ answer_id }) => answer_id).filter(Boolean), ...candidates.data.map(({ id }) => id)])];
  const [questions, answers, sources] = await Promise.all([
    questionIds.length ? db.from("questions").select("id,title,body,slug,hidden_at").in("id", questionIds) : null,
    answerIds.length ? db.from("answers").select("id,body,hidden_at").in("id", answerIds) : null,
    answerIds.length ? db.from("answer_sources").select("id,answer_id,url").in("answer_id", answerIds) : null,
  ]);
  return <div className="narrow"><PageHeading title="Moderation" description="Review reports, source links and earlier moderation actions." />
    <SectionHeading title="Reports" />{reports.data.length ? <div className="stack">{reports.data.map((report) => {
      const question = questions?.data?.find(({ id }) => id === report.question_id);
      const answer = answers?.data?.find(({ id }) => id === report.answer_id);
      return <article key={report.id} className="card panel"><div className="question-tags"><span className="badge">{report.resolved_at ? "Closed" : "Open"}</span><span className="badge">{reportReasons[report.reason as keyof typeof reportReasons]}</span></div>
        <h3 className="mt-2">{question?.title ?? "Question unavailable"}</h3><p className="question-body">{answer?.body ?? question?.body}</p>
        {report.details && <p className="notice">{report.details}</p>}
        <details className="disclosure"><summary>Take action</summary><ActionForm action={moderate} submit="Record moderation action">
          <input type="hidden" name="target" value={report.id} /><label className="field">Action<select name="operation" defaultValue="resolve"><option value="resolve">Resolve report</option><option value="hide">Hide reported content</option><option value="restore">Restore reported content</option><option value="restrict">Restrict author</option><option value="unrestrict">Remove author restriction</option></select></label>
          <label className="field">Moderation reason<textarea name="reason" required minLength={5} maxLength={2000} rows={3} /></label>
        </ActionForm></details>
      </article>;
    })}</div> : <Empty title="No reports to review" compact />}
    <section className="subsection"><SectionHeading title="Policy claims and source reviews" />{candidates.data.length ? <div className="stack">{candidates.data.map((answer) => {
      const question = questions?.data?.find(({ id }) => id === answer.question_id);
      if (!question || question.hidden_at) return null;
      return <article key={answer.id} className="card panel"><Link className="text-link" href={"/q/" + question.slug + "#answer-" + answer.id}>{question.title}</Link><p className="question-body">{answer.body}</p>
        {(sources?.data ?? []).filter(({ answer_id }) => answer_id === answer.id).map(({ id, url }) => <div key={id}><a className="answer-source" href={url} target="_blank" rel="nofollow ugc noopener noreferrer">{URL.parse(url)?.hostname ?? "Source"}</a></div>)}
        <details className="disclosure"><summary>Review answer</summary><ActionForm action={moderate} submit="Save review">
          <input type="hidden" name="target" value={answer.id} /><label className="field">Result<select name="operation"><option value="verified">Verified</option><option value="needs_changes">Needs changes</option></select></label>
          <label className="field">Review again by<input type="date" name="due" required /></label><label className="field">Public review notes<textarea name="reason" required minLength={5} maxLength={2000} rows={3} /></label>
        </ActionForm></details></article>;
    })}</div> : <Empty title="No policy claims to review" compact />}</section>
    <section className="subsection"><SectionHeading title="Moderation history" />{history.data.length ? <div className="stack">{history.data.map((event) => <div className="card list-row" key={event.id}><div><strong>{event.action.replaceAll("_", " ")}</strong><p>{event.reason}</p></div><time className="muted" dateTime={event.created_at}>{dateLabel(event.created_at)}</time></div>)}</div> : <Empty title="No moderation actions recorded" compact />}</section>
  </div>;
}
