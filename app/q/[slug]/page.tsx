import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Bookmark, Check, Flag, MessageCircle, ThumbsUp } from "lucide-react";
import { editQuestion, questionAction, saveAnswer, submitComment } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { ProfileBadges } from "@/components/profile-badges";
import { Empty, StatusPill } from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import { answerTypes, reportReasons, topics } from "@/lib/catalog";
import { authPath } from "@/lib/auth-flow";
import { relativeDate, dateLabel, reviewLabel } from "@/lib/community";
import { directory, getQuestion, one, readPage, type Answer, type Profile, type Question, type SearchParams } from "@/lib/data";
import { database, session } from "@/lib/supabase/server";

type Props = { params: Promise<{ slug: string }>; searchParams: SearchParams };
type Comment = { id: string; author_id: string | null; answer_id: string | null; body: string; created_at: string };

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const question = await getQuestion(slug);
  return question ? { title: question.title, description: question.body.slice(0, 155), alternates: { canonical: "/q/" + slug } } : { title: "Question unavailable" };
}

function Byline({ profile, posted, editorial = false, anonymous = false }: { profile?: Profile; posted: string; editorial?: boolean; anonymous?: boolean }) {
  return <div className="thread-byline">
    <span className="thread-avatar" aria-hidden="true">{editorial ? "C" : anonymous ? "A" : profile?.display_name.slice(0, 1).toUpperCase() ?? "?"}</span>
    {editorial ? <span>CampusRelay editorial</span> : anonymous ? <span>Anonymous student</span> : profile ? <Link href={"/u/" + profile.username}>{profile.display_name}</Link> : <span>Former member</span>}
    <ProfileBadges badges={profile?.profile_badges?.map(({ badge }) => badge) ?? []} />
    <time dateTime={posted}>{relativeDate(posted)}</time>
  </div>;
}

function Report({ question, answer }: { question: Question; answer?: Answer }) {
  return <details className="disclosure thread-report">
    <summary className={buttonVariants({ variant: "ghost", size: "sm" })}><Flag size={14} /> Report {answer ? "answer" : "question"}</summary>
    <ActionForm action={questionAction.bind(null, { type: "report", id: question.id, slug: question.slug, answer: answer?.id })} submit="Send report">
      <label className="field">Reason<select name="reason" defaultValue="" required><option value="" disabled>Select a reason</option>{Object.entries(reportReasons).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label className="field">Details (optional)<textarea name="details" rows={3} maxLength={1000} /></label>
    </ActionForm>
  </details>;
}

function AnswerEditor({ question, answer, links = [] }: { question: Question; answer?: Answer; links?: string[] }) {
  return <ActionForm action={saveAnswer.bind(null, { id: question.id, slug: question.slug }, answer?.id ?? null)} submit={answer ? "Save answer" : "Post answer"} pendingLabel="Saving your answer…" resetAfterSuccess={!answer}>
    <label className="field"><span className="sr-only">Your answer</span><textarea name="body" required minLength={20} maxLength={7000} rows={4} defaultValue={answer?.body} placeholder="Share what helped you…" /></label>
    <details className="thread-options" open={answer ? true : undefined}>
      <summary>Information type and sources</summary>
      <label className="field">Information type<select name="kind" defaultValue={answer?.answer_type ?? "personal_experience"}>{Object.entries(answerTypes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label className="field">Sources (optional)<textarea rows={2} name="sources" defaultValue={links.join("\n")} maxLength={10245} placeholder="One HTTP or HTTPS URL per line (up to 5)" /></label>
      <p className="muted">Link to an official source when sharing immigration or policy information.</p>
    </details>
  </ActionForm>;
}

function ThreadComments({ comments, profiles, question, answer, signedIn }: {
  comments: Comment[]; profiles: Map<string, Profile>; question: Question; answer: string | null; signedIn: boolean;
}) {
  if (!comments.length && !signedIn) return null;
  return <details className="discussion-comments">
    <summary>{comments.length ? comments.length + (comments.length === 1 ? " comment" : " comments") : "Add a comment"}</summary>
    {comments.map((comment) => <article key={comment.id} className="thread-comment">
      <Byline profile={profiles.get(comment.author_id ?? "")} posted={comment.created_at} /><p className="question-body">{comment.body}</p>
    </article>)}
    {signedIn && <ActionForm action={submitComment.bind(null, { id: question.id, slug: question.slug }, answer)} submit="Submit comment" resetAfterSuccess>
      <label className="field">Comment<textarea name="body" required minLength={3} maxLength={2000} rows={2} /></label>
    </ActionForm>}
  </details>;
}

export default async function QuestionPage({ params, searchParams }: Props) {
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  const [question, db, member, universities] = await Promise.all([getQuestion(slug), database(), session(), directory()]);
  if (!question || !db) notFound();
  const page = readPage(search.page);
  const newest = one(search.sort) === "newest";
  const [answerList, saved, myQuestionVote, admin] = await Promise.all([
    db.rpc("relay_ranked_answers", { target: question.id, order_value: newest ? "newest" : "recommended", page_value: page }),
    member ? db.from("bookmarks").select("question_id").eq("question_id", question.id).eq("user_id", member.id).maybeSingle() : null,
    member ? db.from("question_votes").select("question_id").eq("question_id", question.id).eq("user_id", member.id).maybeSingle() : null,
    member ? db.rpc("relay_is_admin") : null,
  ]);
  if (answerList.error) throw new Error("Could not load answers");
  const answers = (answerList.data as Answer[]).slice(0, 20);
  const ids = answers.map(({ id }) => id);
  const commentsQuery = db.from("comments").select("id,author_id,answer_id,body,created_at").eq("question_id", question.id).eq("moderation_status", "approved");
  const { data: commentRows } = await (ids.length ? commentsQuery.or("answer_id.is.null,answer_id.in.(" + ids.join(",") + ")") : commentsQuery.is("answer_id", null)).order("created_at").limit(100);
  const comments = (commentRows ?? []) as Comment[];
  const authorIds = Array.from(new Set([question.author_id, ...answers.map(({ author_id }) => author_id), ...comments.map(({ author_id }) => author_id)].filter((id): id is string => !!id)));
  const [authors, sources, reviews, votes] = await Promise.all([
    authorIds.length ? db.from("profiles").select("id,username,display_name,bio,university_id,profile_badges(badge)").in("id", authorIds) : null,
    ids.length ? db.from("answer_sources").select("answer_id,url").in("answer_id", ids) : null,
    ids.length ? db.from("reviews").select("answer_id,reviewer_id,result,notes,reviewed_at,due_at").is("invalidated_at", null).in("answer_id", ids) : null,
    member && ids.length ? db.from("answer_votes").select("answer_id").eq("user_id", member.id).in("answer_id", ids) : null,
  ]);
  const profiles = new Map(((authors?.data ?? []) as Profile[]).map((profile) => [profile.id, profile]));
  const campus = universities.find(({ id }) => id === question.university_id && id);
  const topic = topics.find(({ slug: topicSlug }) => topicSlug === question.primary_topic);
  const author = question.author_id === member?.id;
  const signIn = "/auth?next=" + encodeURIComponent("/q/" + slug);
  const target = { id: question.id, slug };
  const currentPath = "/q/" + slug;
  const accepted = answers.find(({ id }) => id === question.accepted_answer_id);
  function answerPage(index: number) {
    const params = new URLSearchParams();
    if (newest) params.set("sort", "newest");
    if (index) params.set("page", String(index));
    return currentPath + (params.size ? "?" + params.toString() : "") + "#answers";
  }

  return <div className="discussion">
    <Link className="back-link" href="/board"><ArrowLeft size={16} /> Back to discussions</Link>
    <article className="card thread-post">
      <div className="question-tags"><StatusPill status={question.status} />{topic && <Link className="badge" href={"/board?topic=" + topic.slug}>{topic.name}</Link>}{campus && <Link className="badge" href={"/universities/" + campus.slug}>{campus.name}</Link>}</div>
      <h1>{question.title}</h1>
      <Byline profile={profiles.get(question.author_id ?? "")} posted={question.created_at} editorial={question.editorial} anonymous={question.anonymous} />
      <p className="question-body">{question.body}</p>
      {question.anonymous && <p className="notice" role="status">This anonymous question is public and CampusRelay deletes it {question.expires_at ? "on " + dateLabel(question.expires_at) : "1 day after posting"}. It does not take answers. <Link className="text-link" href={signIn}>Log in</Link> to answer other questions.</p>}
      {question.primary_topic === "visas" && <p className="notice">For current immigration requirements, check <Link href="/resources">official sources</Link>. Community experiences vary.</p>}
      <div className="thread-actions">
        {member && !author ? <ActionForm action={questionAction.bind(null, { ...target, type: "vote", enabled: !myQuestionVote?.data })} submit={<><ThumbsUp size={15} /> Helpful · {question.helpful_count}</>} pressed={!!myQuestionVote?.data} compact /> : <span className="thread-count"><ThumbsUp size={15} />{question.helpful_count} helpful</span>}
        <a className="thread-count" href="#answers"><MessageCircle size={16} />{question.answer_count} {question.answer_count === 1 ? "answer" : "answers"}</a>
        {member && <ActionForm action={questionAction.bind(null, { ...target, type: "bookmark", enabled: !saved?.data })} submit={<><Bookmark size={15} />{saved?.data ? "Saved" : "Save"}</>} pressed={!!saved?.data} compact />}
        {member && <Report question={question} />}
      </div>
      {author && <details className="disclosure thread-options"><summary>Edit question</summary><ActionForm action={editQuestion.bind(null, target)} submit="Save changes">
        <label className="field">Title<input name="title" required minLength={12} maxLength={150} defaultValue={question.title} /></label>
        <label className="field">Description<textarea name="body" required minLength={30} maxLength={5000} rows={5} defaultValue={question.body} /></label>
      </ActionForm></details>}
      <ThreadComments comments={comments.filter(({ answer_id }) => !answer_id)} profiles={profiles} question={question} answer={null} signedIn={!!member} />
    </article>
    <section className="thread-responses" id="answers" aria-labelledby="answers-heading">
      <header className="thread-responses-heading">
        <h2 id="answers-heading">{question.answer_count + (question.answer_count === 1 ? " answer" : " answers")}</h2>
        {question.answer_count > 1 && <nav aria-label="Sort answers" className="thread-sort">
          <Link href={currentPath + "#answers"} aria-current={!newest ? "page" : undefined}>Recommended</Link>
          <Link href={currentPath + "?sort=newest#answers"} aria-current={newest ? "page" : undefined}>Newest</Link>
        </nav>}
      </header>
      {question.anonymous ? <div className="thread-compose thread-guest card" id="write-answer">
        <p>Anonymous questions close after 1 day and do not take answers. Log in to ask your own question and to answer others.</p><Link className={buttonVariants({ size: "sm" })} href={authPath("/auth", currentPath)}>Log in</Link>
      </div> : member ? <details className="thread-compose card" id="write-answer">
        <summary><MessageCircle size={18} /> Write an answer</summary>
        <div className="thread-compose-form"><AnswerEditor question={question} /></div>
      </details> : <div className="thread-compose thread-guest card" id="write-answer">
        <p>You must log in to answer questions.</p><Link className={buttonVariants({ size: "sm" })} href={signIn}>Log in to answer</Link>
      </div>}
      {answers.length === 0 && <Empty title="No answers here yet" description="Share what helped you and give the next student a place to start." compact />}
      {accepted && <a className="thread-accepted-link" href={"#answer-" + accepted.id}><Check size={16} /> Jump to the accepted answer</a>}
      <div className="thread-list">{answers.map((answer) => {
        const isAccepted = answer.id === question.accepted_answer_id;
        const isOwn = answer.author_id === member?.id;
        const links = (sources?.data ?? []).filter(({ answer_id }) => answer_id === answer.id).map(({ url }) => url);
        const review = reviews?.data?.find(({ answer_id }) => answer_id === answer.id);
        const voted = !!votes?.data?.some(({ answer_id }) => answer_id === answer.id);
        return <article id={"answer-" + answer.id} className={"thread-answer" + (isAccepted ? " thread-answer-accepted" : "")} key={answer.id}>
          {isAccepted && <p className="thread-accepted-label"><Check size={16} /> Accepted answer</p>}
          <div className="thread-answer-header"><Byline profile={profiles.get(answer.author_id ?? "")} posted={answer.updated_at} editorial={answer.editorial} />
            <div className="question-tags"><span className="badge">{answerTypes[answer.answer_type]}</span>{review && <span className="badge purple">{reviewLabel(review.due_at, review.result)}</span>}</div>
          </div>
          <p className="question-body">{answer.body}</p>
          {links.length > 0 && <ul className="thread-sources">{links.map((url) => <li key={url}><a className="answer-source" href={url} target="_blank" rel="nofollow ugc noopener noreferrer"><ArrowUpRight size={14} />{URL.parse(url)?.hostname ?? "Source"}</a></li>)}</ul>}
          {review && <details className="thread-options"><summary>Review details</summary><p className="muted">Recorded {dateLabel(review.reviewed_at)} · due {dateLabel(review.due_at)}</p><p className="question-body">{review.notes}</p></details>}
          <div className="thread-actions">
            {member && !isOwn ? <ActionForm action={questionAction.bind(null, { ...target, type: "vote", answer: answer.id, enabled: !voted })} submit={<><ThumbsUp size={15} /> Helpful · {answer.helpful_count}</>} pressed={voted} compact variant="ghost" /> : <span className="thread-count">{answer.helpful_count} helpful</span>}
            {(author || admin?.data === true) && answer.author_id !== question.author_id && <ActionForm action={questionAction.bind(null, { ...target, type: "accept", answer: isAccepted ? null : answer.id })} submit={isAccepted ? "Undo acceptance" : "Accept answer"} compact />}
            {member && <Report question={question} answer={answer} />}
          </div>
          {isOwn && <details className="disclosure thread-options"><summary>Edit answer</summary><AnswerEditor question={question} answer={answer} links={links} /></details>}
          <ThreadComments comments={comments.filter(({ answer_id }) => answer_id === answer.id)} profiles={profiles} question={question} answer={answer.id} signedIn={!!member} />
        </article>;
      })}</div>
      <div className="pagination">{page > 0 && <Link className="text-link" href={answerPage(page - 1)}>Previous answers</Link>}{answerList.data.length > 20 && page < 1000 && <Link className="text-link" href={answerPage(page + 1)}>More answers</Link>}</div>
    </section>
  </div>;
}
