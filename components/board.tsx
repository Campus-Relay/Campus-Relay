import Link from "next/link";
import { ArrowLeft, ArrowRight, CircleCheck, CircleHelp, MessagesSquare, Search, SlidersHorizontal, ThumbsUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/shared";
import { directory, one, readPage, searchQuestions, topicDirectory, type Question } from "@/lib/data";
import { relativeDate } from "@/lib/community";
import { statuses } from "@/lib/catalog";
import { LiveRefresh } from "@/components/live-refresh";
import { ProfileBadges } from "@/components/profile-badges";
import { backendConfigured } from "@/lib/supabase/config";
import { database, session } from "@/lib/supabase/server";
import "./question-board.css";

const lanes = [
  { id: "open", label: "Awaiting answers", icon: CircleHelp },
  { id: "discussion", label: "In discussion", icon: MessagesSquare },
  { id: "resolved", label: "Resolved", icon: CircleCheck },
] as const;

export async function Board({ params }: { params: Record<string, string | string[] | undefined> }) {
  const [universities, topics, member, db] = await Promise.all([directory(), topicDirectory(), session(), database()]);
  const query = one(params.q).trim().slice(0, 150);
  const topic = topics.find((entry) => entry.slug === one(params.topic))?.slug;
  const campus = universities.find((entry) => entry.slug === one(params.university));
  const status = lanes.find(({ id }) => id === one(params.status))?.id;
  const selectedTab = lanes.find(({ id }) => id === one(params.tab))?.id;
  const sort = one(params.sort) === "helpful" ? "helpful" : "newest";
  const shown = status ? lanes.filter(({ id }) => id === status) : lanes;
  const base = new URLSearchParams(Object.entries({
    q: query, topic: topic ?? "", university: campus?.slug ?? "", status: status ?? "", sort: sort === "helpful" ? sort : "",
  }).filter(([, value]) => value));
  const pages = new Map(lanes.map(({ id }) => [id, readPage(params["page_" + id] ?? (status === id ? params.page : undefined))]));
  function href(values: Record<string, string>) {
    const next = new URLSearchParams(base);
    for (const [id, page] of pages) if (page) next.set("page_" + id, String(page));
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    return "/board" + (next.size ? "?" + next.toString() : "");
  }
  const results = await Promise.all(shown.map(({ id }) => searchQuestions({
    query, topic, university: campus?.id, sort, status: id, page: pages.get(id),
  })));
  const populated = (["discussion", "resolved", "open"] as const).find((lane) =>
    results[shown.findIndex(({ id }) => id === lane)]?.items.length);
  const active = selectedTab ?? populated ?? "discussion";
  const items = results.flatMap(({ items }) => items);
  const authors = [...new Set(items.flatMap(({ author_id }) => author_id ? [author_id] : []))];
  const [matched, profiles] = await Promise.all([
    member && items.length ? member.db.from("notifications").select("question_id").eq("kind", "matched_question").in("question_id", items.map(({ id }) => id)) : null,
    db && authors.length ? db.from("profiles").select("id,display_name,profile_badges(badge)").in("id", authors) : null,
  ]);
  const matches = new Set((matched?.data ?? []).map(({ question_id }) => question_id));
  const people = new Map((profiles?.data ?? []).map((profile) => [profile.id, profile]));
  const campusNames = new Map(universities.map(({ id, name }) => [id, name]));
  const topicNames = new Map(topics.map(({ slug, name }) => [slug, name]));
  function card(question: Question) {
    const person = people.get(question.author_id ?? "");
    const campusName = campusNames.get(question.university_id ?? "");
    return <li key={question.id}>
      <Link href={"/q/" + question.slug} className="board-row kanban-card">
        <div className="kanban-tags"><span className="kanban-topic">{topicNames.get(question.primary_topic) ?? question.primary_topic}</span>
          {question.anonymous && <span className="badge">Anonymous · expires in 1 day</span>}
          {matches.has(question.id) && <span className="badge">Matched to you</span>}</div>
        <h3>{question.title}</h3>
        <p className="kanban-excerpt">{question.body}</p>
        <div className="kanban-byline">{question.editorial ? <span>CampusRelay editorial</span> : question.anonymous ? <span>Anonymous student</span> : person && <><span>{person.display_name}</span><ProfileBadges badges={person.profile_badges.map(({ badge }) => badge)} /></>}
          {campusName && <span>{campusName}</span>}</div>
        <div className="kanban-card-footer">
          <time dateTime={question.created_at}>{relativeDate(question.created_at)}</time>
          <span><MessagesSquare size={15} aria-hidden="true" />{question.answer_count}<span className="sr-only"> answers</span></span>
          <span><ThumbsUp size={14} aria-hidden="true" />{question.helpful_count}<span className="sr-only"> helpful votes</span></span>
        </div>
      </Link>
    </li>;
  }

  return <div className="kanban">
    <form action="/board" className="kanban-toolbar">
      {status && <input type="hidden" name="status" value={status} />}
      <label className="kanban-search"><Search size={18} aria-hidden="true" /><span className="sr-only">Search discussions</span><input type="search" name="q" defaultValue={query} maxLength={150} placeholder="Search discussions" /></label>
      <Button size="sm" variant="outline">Search</Button>
      <details className="board-filter" open={Boolean(topic || campus || sort !== "newest") || undefined}>
        <summary><SlidersHorizontal size={17} /> Filters</summary>
        <div className="board-filter-fields">
          <label className="field">Topic<select name="topic" defaultValue={topic ?? ""}><option value="">All topics</option>{topics.map(({ slug, name }) => <option key={slug} value={slug}>{name}</option>)}</select></label>
          <label className="field">University<select name="university" defaultValue={campus?.slug ?? ""}><option value="">All universities</option>{universities.map(({ slug, name }) => <option key={slug} value={slug}>{name}</option>)}</select></label>
          <label className="field">Sort by<select name="sort" defaultValue={sort}><option value="newest">Newest</option><option value="helpful">Most helpful</option></select></label>
          <Button size="sm" variant="outline">Apply filters</Button>
        </div>
      </details>
      <div className="kanban-tools">{base.size > 0 && <Link href="/board" className="text-link">Clear filters</Link>}{backendConfigured && <LiveRefresh />}</div>
    </form>
    {status && <Link href={href({ status: "", tab: status })} className="back-link"><ArrowLeft size={15} /> All columns</Link>}
    {shown.length > 1 && <nav className="kanban-mobile" aria-label="Discussion columns">{lanes.map(({ id, label }) =>
      <Link key={id} href={href({ tab: id })} aria-current={active === id ? "page" : undefined}>{label}</Link>)}</nav>}
    {results.every(({ unavailable }) => unavailable) ? <Empty title="The question board is currently unavailable" description="Try refreshing or browse official resources." href="/resources" action="Official resources" /> :
      <div className={"kanban-grid" + (status ? " kanban-single" : "")}>{shown.map(({ id, label, icon: Icon }, index) => {
        const { items, unavailable } = results[index];
        const page = pages.get(id) ?? 0;
        return <section key={id} className={"kanban-lane lane-" + id} data-active={status === id || active === id} aria-labelledby={"lane-" + id}>
          <header><span className="kanban-lane-icon"><Icon size={17} aria-hidden="true" /></span><h2 id={"lane-" + id}>{label}</h2>
            <span className="kanban-count" aria-label={items.length + " on this page"}>{items.length}</span>
            {!status && <Link className="kanban-all" href={href({ status: id })} aria-label={"See all " + label.toLowerCase()}><ArrowRight size={17} /></Link>}</header>
          {items.length ? <ul>{items.map(card)}</ul> : <Empty title={unavailable ? "Couldn’t load this column" : base.size ? "No matching discussions" : statuses[id].empty}
            href={id === "open" && !base.size ? "/ask" : undefined} action="Ask a question" compact />}
          <div className="pagination">{page > 0 && <Link href={href({ ["page_" + id]: String(page - 1), tab: id })} className="text-link">Previous</Link>}
            {items.length === 12 && page < 1000 && <Link href={href({ ["page_" + id]: String(page + 1), tab: id })} className="text-link">More <ArrowRight size={14} /></Link>}</div>
        </section>;
      })}</div>}
  </div>;
}
