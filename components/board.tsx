import Link from "next/link";
import { RefreshCw, Search } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Empty, QuestionCard } from "@/components/shared";
import { directory, one, readPage, searchQuestions, topicDirectory, type Question, type Status } from "@/lib/data";
import { statuses } from "@/lib/catalog";
import { LiveRefresh } from "@/components/live-refresh";
import { backendConfigured } from "@/lib/supabase/config";
import { session } from "@/lib/supabase/server";

export async function Board({ params }: { params: Record<string, string | string[] | undefined> }) {
  const [universities, topics] = await Promise.all([directory(), topicDirectory()]);
  const query = one(params.q).slice(0, 150);
  const topic = topics.find((entry) => entry.slug === one(params.topic))?.slug ?? "";
  const university = universities.find((entry) => entry.slug === one(params.university));
  const statusInput = one(params.status);
  const status = Object.hasOwn(statuses, statusInput) ? statusInput as Status : undefined;
  const activeTabInput = one(params.tab);
  const activeTab: Status = Object.hasOwn(statuses, activeTabInput) ? activeTabInput as Status : "open";
  const sort = ["helpful", "unanswered"].includes(one(params.sort)) ? one(params.sort) : "newest";
  const columns = status ? [status] : sort === "unanswered" ? ["open", "discussion", "resolved"] as Status[] : Object.keys(statuses) as Status[];
  const base = new URLSearchParams(Object.entries({ q: query, topic, university: university?.slug ?? "", sort: sort === "newest" ? "" : sort, status: status ?? "" }).filter(([, value]) => value));
  function href(values: Record<string, string>) {
    const next = new URLSearchParams(base);
    Object.entries(values).forEach(([key, value]) => value ? next.set(key, value) : next.delete(key));
    return "/board" + (next.size ? "?" + next.toString() : "");
  }
  const [results, member] = await Promise.all([
    Promise.all(columns.map((column) => university && !university.id && backendConfigured
      ? { items: [] as Question[], unavailable: false }
      : searchQuestions({ query, topic, university: university?.id, sort, status: column, page: readPage(params["page_" + column]) }))),
    session(),
  ]);
  const matched = member ? await member.db.from("notifications").select("question_id").eq("kind", "matched_question").in("question_id", results.flatMap(({ items }) => items.map(({ id }) => id)).concat("00000000-0000-0000-0000-000000000000")) : null;
  const matches = new Set((matched?.data ?? []).map(({ question_id }) => question_id));
  return <>
    <form action="/board" className="filter-bar card">
      <label className="search-field">Search<input type="search" name="q" defaultValue={query} placeholder="Search questions" maxLength={150} /></label>
      <label>Topic<select name="topic" defaultValue={topic}><option value="">All topics</option>{topics.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>
      <label>University<select name="university" defaultValue={university?.slug ?? ""}><option value="">All universities</option>{universities.map((entry) => <option key={entry.slug} value={entry.slug}>{entry.name}</option>)}</select></label>
      <label>Status<select name="status" defaultValue={status ?? ""}><option value="">All statuses</option>{Object.entries(statuses).map(([key, item]) => <option key={key} value={key}>{item.title}</option>)}</select></label>
      <label>Sort<select name="sort" defaultValue={sort}><option value="newest">Newest</option><option value="unanswered">Unanswered first</option><option value="helpful">Most helpful</option></select></label>
      <Button size="sm"><Search size={15} /> Apply</Button>
    </form>
    <div className="row-actions" style={{ margin: "0 0 12px" }}>{base.size > 0 && <Link href="/board" className="text-link">Clear filters</Link>}{backendConfigured && <LiveRefresh />}{!backendConfigured && <Link href={href({})} className={buttonVariants({ variant: "outline", size: "sm" })}><RefreshCw size={14} /> Refresh board</Link>}</div>
    {results.every(({ unavailable }) => unavailable) ? <Empty title="The question board is currently unavailable" description="Try refreshing or browse the official resources." href="/resources" action="Official resources" /> : <>
      {!status && <nav aria-label="Question status tabs" className="status-tabs mobile-tabs">{columns.map((column) => <Link key={column} aria-current={activeTab === column ? "page" : undefined} className={buttonVariants({ variant: activeTab === column ? "default" : "outline", size: "sm" })} href={href({ tab: column })}>{statuses[column].title}</Link>)}</nav>}
      <div className={status ? "" : "board-columns"}>{columns.map((column, index) => {
        const page = readPage(params["page_" + column]);
        const { items, unavailable } = results[index];
        return <section key={column} className={"board-column" + (status ? " single" : "")} data-mobile-active={column === activeTab}>
          <h2><span className={"status-dot " + statuses[column].dot} />{statuses[column].title}</h2>
          <div className="stack">{items.length ? items.map((question) => <QuestionCard key={question.id} question={question} universities={universities} matched={matches.has(question.id)} />) :
            <Empty title={unavailable ? "Couldn’t load this column" : base.size ? "No matching questions" : statuses[column].empty} compact />}</div>
          <div className="pagination">{page > 0 && <Link href={href({ ["page_" + column]: String(page - 1), tab: column })} className="text-link">Previous</Link>}{items.length === 12 && page < 1000 && <Link href={href({ ["page_" + column]: String(page + 1), tab: column })} className="text-link">Next</Link>}</div>
        </section>;
      })}</div>
    </>}
  </>;
}
