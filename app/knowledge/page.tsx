import Link from "next/link";
import { ArrowUpRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty, PageHeading } from "@/components/shared";
import { directory, one, readPage, searchQuestions, topicDirectory, type SearchParams } from "@/lib/data";
import { database } from "@/lib/supabase/server";
import { dateLabel } from "@/lib/community";

export const metadata = { title: "Knowledge library", alternates: { canonical: "/knowledge" } };
export default async function Knowledge({ searchParams }: { searchParams: SearchParams }) {
  const [params, universities, topics, db] = await Promise.all([searchParams, directory(), topicDirectory(), database()]);
  const query = one(params.q).slice(0, 150);
  const topic = topics.find((item) => item.slug === one(params.topic))?.slug;
  const university = universities.find((entry) => entry.slug === one(params.university));
  const page = readPage(params.page);
  const articleQuery = db?.from("knowledge_articles").select("slug,title,body").is("archived_at", null).order("title").limit(15);
  const [{ items, unavailable }, articles] = await Promise.all([
    searchQuestions({ query, topic, university: university?.id, status: "resolved", page }),
    articleQuery && !topic && !university && page === 0
      ? (query ? articleQuery.textSearch("title", query, { type: "websearch", config: "simple" }) : articleQuery) : null,
  ]);
  const ids = items.map(({ accepted_answer_id }) => accepted_answer_id).filter((id): id is string => !!id);
  const [answers, sources] = db && ids.length ? await Promise.all([
    db.from("answers").select("id,body,updated_at").in("id", ids).is("deleted_at", null).eq("moderation_status", "approved").is("hidden_at", null),
    db.from("answer_sources").select("answer_id,url").in("answer_id", ids),
  ]) : [null, null];
  function href(next: number) {
    return "/knowledge?" + new URLSearchParams({ q: query, topic: topic ?? "", university: university?.slug ?? "", page: String(next) });
  }
  return <><PageHeading title="Knowledge library" description="Explore questions with answers accepted by the students who asked them." />
    <form className="filter-bar card"><label className="search-field">Search<input type="search" name="q" defaultValue={query} placeholder="Search resolved questions" maxLength={150} /></label>
      <label>Topic<select name="topic" defaultValue={topic ?? ""}><option value="">All topics</option>{topics.map((entry) => <option key={entry.slug} value={entry.slug}>{entry.name}</option>)}</select></label>
      <label>University<select name="university" defaultValue={university?.slug ?? ""}><option value="">All universities</option>{universities.map((entry) => <option key={entry.slug} value={entry.slug}>{entry.name}</option>)}</select></label>
      <Button><Search size={16} /> Apply</Button>
    </form>
    <div className="stack">{items.map((question) => {
      const answer = answers?.data?.find(({ id }) => id === question.accepted_answer_id);
      const links = (sources?.data ?? []).filter(({ answer_id }) => answer_id === answer?.id);
      return <article className="card panel" key={question.id}><h3><Link className="text-link" href={"/q/" + question.slug}>{question.title} <ArrowUpRight size={15} /></Link></h3>
        {answer && <><p className="question-body">{answer.body.length > 280 ? answer.body.slice(0, 277) + "…" : answer.body}</p><p className="muted">Answer updated {dateLabel(answer.updated_at)}</p></>}
        {links.map(({ url }) => <div key={url}><a href={url} target="_blank" rel="nofollow ugc noopener noreferrer" className="answer-source">{URL.parse(url)?.hostname ?? "Source"} <ArrowUpRight size={14} /></a></div>)}
      </article>;
    })}</div>
    {!!articles?.data?.length && <section className="subsection stack" aria-label="CampusRelay guides">
      <h2 className="library-heading">CampusRelay guides</h2>
      {articles.data.map((article) => <details key={article.slug} className="card panel library-article">
        <summary>{article.title}</summary><p className="question-body">{article.body}</p>
      </details>)}</section>}
    {items.length === 0 && !articles?.data?.length && <Empty title={unavailable ? "The knowledge library is currently unavailable" : "No articles or resolved questions match yet"} href="/board" action="Explore the board" />}
    <div className="pagination">{page > 0 && <Link className="text-link" href={href(page - 1)}>Previous</Link>}{items.length === 12 && page < 1000 && <Link className="text-link" href={href(page + 1)}>Next</Link>}</div>
  </>;
}
