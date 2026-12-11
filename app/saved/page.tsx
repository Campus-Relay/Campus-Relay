import Link from "next/link";
import { Empty, PageHeading, QuestionCard } from "@/components/shared";
import { ActionForm } from "@/components/action-form";
import { questionAction } from "@/app/actions";
import { requireMember } from "@/lib/access";
import { directory, questionFields, readPage, type Question, type SearchParams } from "@/lib/data";

export const metadata = { title: "Saved questions", robots: { index: false, follow: false } };
export default async function Saved({ searchParams }: { searchParams: SearchParams }) {
  const [member, params, universities] = await Promise.all([requireMember("/saved"), searchParams, directory()]);
  const page = readPage(params.page);
  const { data: bookmarks, error } = await member.db.from("bookmarks").select("question_id").eq("user_id", member.id).order("created_at", { ascending: false }).order("question_id").range(page * 20, page * 20 + 19);
  if (error) throw new Error("Could not load saved questions");
  const ids = bookmarks.map(({ question_id }) => question_id);
  const { data } = ids.length ? await member.db.from("questions").select(questionFields).in("id", ids).eq("moderation_status", "approved").is("hidden_at", null).is("deleted_at", null) : { data: [] };
  const questions = new Map(((data ?? []) as Question[]).map((question) => [question.id, question]));
  return <><PageHeading title="Saved questions" description="Return to conversations you want to keep." />
    {questions.size ? <div className="grid-3 list-grid">{ids.map((id) => {
      const question = questions.get(id);
      if (!question) return null;
      return <div key={id} className="stack"><QuestionCard question={question} universities={universities} /><ActionForm action={questionAction.bind(null, { type: "bookmark", id, slug: question.slug, enabled: false })} submit="Remove bookmark" compact /></div>;
    })}</div> : <Empty title="No saved questions on this page" href="/board" action="Explore the board" />}
    <div className="pagination">{page > 0 && <Link className="text-link" href={"/saved?page=" + (page - 1)}>Previous</Link>}{ids.length === 20 && page < 1000 && <Link className="text-link" href={"/saved?page=" + (page + 1)}>Next</Link>}</div>
  </>;
}
