import Link from "next/link";
import { ArrowRight, BookOpen, GraduationCap, MessageCircle, Search, SlidersHorizontal, ThumbsUp } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Empty, StatusPill } from "@/components/shared";
import { directory, one, readPage, searchQuestions, topicDirectory, type Question, type Status } from "@/lib/data";
import { relativeDate } from "@/lib/community";
import { statuses } from "@/lib/catalog";
import { LiveRefresh } from "@/components/live-refresh";
import { ProfileBadges } from "@/components/profile-badges";
import { backendConfigured } from "@/lib/supabase/config";
import { database, session } from "@/lib/supabase/server";

const views = [
  { id: "", label: "All discussions" }, { id: "open", label: "Unanswered" },
  { id: "discussion", label: "In discussion" }, { id: "resolved", label: "Resolved" },
];

export async function Board({ params }: { params: Record<string, string | string[] | undefined> }) {
  const [universities, topics, member, db] = await Promise.all([directory(), topicDirectory(), session(), database()]);
  const query = one(params.q).trim().slice(0, 150);
  const topic = topics.find((entry) => entry.slug === one(params.topic))?.slug;
  const university = universities.find((entry) => entry.slug === one(params.university));
  const statusInput = one(params.status) || one(params.tab);
  const status = Object.hasOwn(statuses, statusInput) ? statusInput as Status : undefined;
  const sort = ["helpful", "unanswered"].includes(one(params.sort)) ? one(params.sort) : "newest";
  const page = readPage(params.page ?? (status ? params["page_" + status] : undefined));
  const base = new URLSearchParams(Object.entries({ q: query, topic: topic ?? "", university: university?.slug ?? "", sort: sort === "newest" ? "" : sort, status: status ?? "" }).filter(([, value]) => value));
  function href(values: Record<string, string>) {
    const next = new URLSearchParams(base);
    Object.entries(values).forEach(([key, value]) => value ? next.set(key, value) : next.delete(key));
    return "/board" + (next.size ? "?" + next.toString() : "");
  }
  const { items, unavailable } = await searchQuestions({ query, topic, university: university?.id, sort, status, page });
  const matched = member && items.length ? await member.db.from("notifications").select("question_id")
    .eq("kind", "matched_question").in("question_id", items.map(({ id }) => id)) : null;
  const matches = new Set((matched?.data ?? []).map(({ question_id }) => question_id));
  const authorIds = [...new Set(items.flatMap(({ author_id }) => author_id ? [author_id] : []))];
  const { data: profiles } = db && authorIds.length ? await db.from("profiles").select("id,display_name,profile_badges(badge)").in("id", authorIds) : { data: [] };
  const authors = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
  const universityNames = new Map(universities.map(({ id, name }) => [id, name]));
  const topicNames = new Map(topics.map(({ slug, name }) => [slug, name]));
  const section = views.find(({ id }) => id === (status ?? ""))?.label;
  const title = unavailable ? "The question board is currently unavailable" : status === "open" && !query && !topic && !university
    ? statuses.open.empty : base.size || page ? "No discussions match here" : "Start the first discussion";

  function row(question: Question) {
    const campus = question.university_id && universityNames.get(question.university_id);
    const author = question.author_id ? authors.get(question.author_id) : undefined;
    return <li key={question.id}>
      <Link href={"/q/" + question.slug} className="board-row">
        <div className="board-row-copy">
          <p className="board-row-topic">{topicNames.get(question.primary_topic) ?? question.primary_topic}{campus && " · " + campus}</p>
          <h3>{question.title}</h3>
          <p className="board-row-excerpt">{question.body}</p>
          <div className="board-row-details"><StatusPill status={question.status} /><time dateTime={question.created_at}>{relativeDate(question.created_at)}</time>
            {author && <><span>{author.display_name}</span><ProfileBadges badges={author.profile_badges.map(({ badge }) => badge)} /></>}
            {matches.has(question.id) && <span className="badge">Matched to you</span>}</div>
        </div>
        <div className="board-row-stats">
          <span><MessageCircle size={17} aria-hidden="true" />{question.answer_count} <span>{question.answer_count === 1 ? "answer" : "answers"}</span></span>
          <span><ThumbsUp size={16} aria-hidden="true" />{question.helpful_count} <span>helpful</span></span>
        </div>
      </Link>
    </li>;
  }

  return <div className="board-layout">
    <section className="board-feed" aria-labelledby="board-feed-title">
      <nav aria-label="Discussion status" className="board-tabs">{views.map(({ id, label }) =>
        <Link key={id} href={href({ status: id })} aria-current={(status ?? "") === id ? "page" : undefined}>{label}</Link>
      )}</nav>
      <form action="/board" className="board-toolbar">
        <input type="hidden" name="status" value={status ?? ""} />
        <label className="board-search"><Search size={18} /><span className="sr-only">Search discussions</span><input type="search" name="q" defaultValue={query} placeholder="Search discussions" maxLength={150} /></label>
        <Button size="sm" variant="outline">Search</Button>
        <details className="board-filter" open={Boolean(topic || university || sort !== "newest") || undefined}>
          <summary><SlidersHorizontal size={17} /> Filters</summary>
          <div className="board-filter-fields">
            <label className="field">Topic<select name="topic" defaultValue={topic ?? ""}><option value="">All topics</option>{topics.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>
            <label className="field">University<select name="university" defaultValue={university?.slug ?? ""}><option value="">All universities</option>{universities.map((entry) => <option key={entry.slug} value={entry.slug}>{entry.name}</option>)}</select></label>
            <label className="field">Sort by<select name="sort" defaultValue={sort}><option value="newest">Newest</option><option value="unanswered">Unanswered first</option><option value="helpful">Most helpful</option></select></label>
            <Button size="sm" variant="outline">Apply filters</Button>
          </div>
        </details>
      </form>
      <div className="board-feed-heading"><h2 id="board-feed-title">{query ? "Search results" : section}</h2>
        <div>{base.size > 0 && <Link href="/board" className="text-link">Clear filters</Link>}{backendConfigured && <LiveRefresh />}</div>
      </div>
      {items.length ? <ul className="board-feed-list">{items.map(row)}</ul> :
        <Empty title={title} description={unavailable ? "Try refreshing or browse official resources." : !base.size && !page ? "Ask about life or study in Malaysia and start a conversation other students can join." : undefined}
          href={unavailable ? "/resources" : !base.size && !page ? "/ask" : undefined}
          action={unavailable ? "Official resources" : "Ask a question"} />}
      <div className="pagination">{page > 0 && <Link href={href({ page: String(page - 1) })} className="text-link">Previous</Link>}
        {items.length === 12 && page < 1000 && <Link href={href({ page: String(page + 1) })} className="text-link">More discussions <ArrowRight size={14} /></Link>}</div>
    </section>
    <aside className="board-sidebar">
      <section className="card board-side-card">
        <h2>Explore by topic</h2>
        <div>{topics.map(({ slug, name }) => <Link key={slug} href={href({ topic: topic === slug ? "" : slug })} aria-current={topic === slug ? "page" : undefined}>{name}<ArrowRight size={15} /></Link>)}</div>
      </section>
      <section className="card board-side-card">
        <h2>Find your way</h2>
        <div><Link href="/universities"><GraduationCap size={18} /> University directory</Link><Link href="/resources"><BookOpen size={18} /> Official resources</Link></div>
        <Link href="/ask" className={buttonVariants({ variant: "outline", size: "sm" })}>Ask a question <ArrowRight size={15} /></Link>
      </section>
    </aside>
  </div>;
}
