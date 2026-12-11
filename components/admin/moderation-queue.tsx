import Link from "next/link";
import { retryModeration, reviewContent } from "@/app/admin/actions";
import { ActionForm } from "@/components/action-form";
import { Empty } from "@/components/shared";
import { one, readPage } from "@/lib/data";
import { relativeDate } from "@/lib/community";
import type { AdminDb, AdminParams } from "./types";

const typeOptions = [
  { id: "question", table: "questions", label: "Questions", min: 30, max: 5000 },
  { id: "answer", table: "answers", label: "Answers", min: 20, max: 7000 },
  { id: "comment", table: "comments", label: "Comments", min: 3, max: 2000 },
] as const;
const states = ["pending", "approved", "rejected"] as const;

type Entry = { id: string; author_id: string | null; body: string; title?: string; question_id?: string; created_at: string };

export async function ModerationQueue({ db, params }: { db: AdminDb; params: AdminParams }) {
  const type = typeOptions.find(({ id }) => id === one(params.kind)) ?? typeOptions[0];
  const state = states.find((entry) => entry === one(params.state)) ?? "pending";
  const page = readPage(params.page);
  const query = db.from(type.table).select("id,author_id,body,created_at," + (type.id === "question" ? "title" : "question_id"))
    .eq("moderation_status", state).order("created_at", { ascending: state === "pending" }).order("id").range(page * 15, page * 15 + 15);
  const { data, error } = await (type.id === "comment" ? query : query.is("deleted_at", null));
  if (error) throw new Error("Could not load moderation queue");
  const entries = (data ?? []) as unknown as Entry[];
  const authorIds = Array.from(new Set(entries.flatMap(({ author_id }) => author_id ? [author_id] : [])));
  const questions = Array.from(new Set(entries.flatMap(({ question_id }) => question_id ? [question_id] : [])));
  const [members, parents, sources] = await Promise.all([
    authorIds.length ? db.from("profiles").select("id,display_name").in("id", authorIds) : null,
    questions.length ? db.from("questions").select("id,title,moderation_status").in("id", questions) : null,
    type.id === "answer" && entries.length ? db.from("answer_sources").select("answer_id,url").in("answer_id", entries.map(({ id }) => id)) : null,
  ]);
  const href = (kind: string, status: string, index = 0) => "/admin?" + new URLSearchParams({ kind, state: status, ...(index ? { page: String(index) } : {}) });
  return <section className="admin-stack" aria-label="Moderation queue">
    <div className="admin-filter card">
      <nav aria-label="Submission type">{typeOptions.map(({ id, label }) => <Link key={id} href={href(id,state)} aria-current={type.id === id ? "page" : undefined}>{label}</Link>)}</nav>
      <nav aria-label="Submission state">{states.map((entry) => <Link key={entry} href={href(type.id,entry)} aria-current={entry === state ? "page" : undefined}>{entry}</Link>)}</nav>
    </div>
    {!entries.length && <Empty title={"No " + state + " " + type.label.toLowerCase()} />}
    {entries.slice(0, 15).map((entry) => {
      const parent = parents?.data?.find(({ id }) => id === entry.question_id);
      return <article className="card admin-entry" key={entry.id}>
        <div className="admin-entry-head"><h2>{entry.title ?? (parent ? "On " + parent.title : type.label)}</h2><span className={"badge admin-state-" + state}>{state}</span></div>
        <p className="muted">{members?.data?.find(({id}) => id === entry.author_id)?.display_name ?? "Former member"} · {relativeDate(entry.created_at)}{parent && " · Question " + parent.moderation_status}</p>
        <p className="question-body">{entry.body}</p>
        {(sources?.data ?? []).filter(({ answer_id }) => answer_id === entry.id).map(({ url }) =>
          <p key={url}><a className="answer-source" href={url} target="_blank" rel="noopener noreferrer">{url}</a></p>)}
        <details className="disclosure"><summary>Review submission</summary>
          <ActionForm action={reviewContent} submit="Save decision">
            <input type="hidden" name="target" value={entry.id} /><input type="hidden" name="item" value={type.id} />
            {type.id === "question" && <label className="field">Title<input name="title" defaultValue={entry.title} required minLength={12} maxLength={150} /></label>}
            <label className="field">Content<textarea name="body" defaultValue={entry.body} rows={5} required minLength={type.min} maxLength={type.max} /></label>
            <div className="form-grid"><label className="field">Decision<select name="decision"><option value="edit">Save edits</option><option value="approved">Approve and publish</option><option value="rejected">Reject and hide</option></select></label>
              <label className="field">Audit reason<input name="reason" placeholder="Reason for your decision" required minLength={5} maxLength={2000} /></label></div>
          </ActionForm>
        </details>
        {state === "pending" && <div className="admin-retry"><ActionForm action={retryModeration.bind(null, type.id, entry.id)} submit="Recheck with AI" pendingLabel="Checking submission…" variant="outline" /></div>}
      </article>;
    })}
    <div className="pagination">{page > 0 && <Link className="text-link" href={href(type.id,state,page - 1)}>Previous page</Link>}{entries.length > 15 && <Link className="text-link" href={href(type.id,state,page + 1)}>Next page</Link>}</div>
  </section>;
}
