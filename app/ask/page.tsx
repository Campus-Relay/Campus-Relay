import Link from "next/link";
import { QuestionComposer } from "@/components/question-composer";
import { PageHeading } from "@/components/shared";
import { authPath } from "@/lib/auth-flow";
import { directory, one, topicDirectory, type SearchParams } from "@/lib/data";
import { session } from "@/lib/supabase/server";

export const metadata = { title: "Ask a question", robots: { index: false, follow: false } };
export default async function AskPage({ searchParams }: { searchParams: SearchParams }) {
  const [member, universities, topics, params] = await Promise.all([session(), directory(), topicDirectory(), searchParams]);
  const selected = universities.find(({ slug }) => slug === one(params.university));
  const askPath = selected ? "/ask?university=" + encodeURIComponent(selected.slug) : "/ask";
  return <div className="narrow">
    <PageHeading title="Ask a question" description="Share where you’re in the process and what you’d like another student to help with." back={{ href: "/board", label: "Question board" }} />
    {!member && <p className="notice" role="note">
      Your question will appear anonymously if approved and expires one day after submission. To answer questions or track your own submissions, <Link className="text-link" href={authPath("/auth", askPath)}>log in</Link> or <Link className="text-link" href={authPath("/auth", askPath, false, { mode: "register" })}>create an account</Link>.
    </p>}
    <div className="card panel"><QuestionComposer universities={universities} topics={topics} anonymous={!member} universityId={selected?.id ?? undefined} /></div>
  </div>;
}
