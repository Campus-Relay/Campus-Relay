import Link from "next/link";
import { QuestionComposer } from "@/components/question-composer";
import { PageHeading } from "@/components/shared";
import { authPath } from "@/lib/auth-flow";
import { directory, topicDirectory } from "@/lib/data";
import { session } from "@/lib/supabase/server";

export const metadata = { title: "Ask a question", robots: { index: false, follow: false } };
export default async function AskPage() {
  const [member, universities, topics] = await Promise.all([session(), directory(), topicDirectory()]);
  return <div className="narrow">
    <PageHeading title="Ask a question" description="Share where you’re in the process and what you’d like another student to help with." back={{ href: "/board", label: "Question board" }} />
    {!member && <p className="notice" role="note">
      You are not logged in, so this question is anonymous. It is public and <strong>CampusRelay deletes it 1 day after you post it</strong>. You cannot answer other questions until you <Link className="text-link" href={authPath("/auth", "/ask")}>log in</Link> or <Link className="text-link" href={authPath("/auth", "/ask", false, { mode: "register" })}>create an account</Link>.
    </p>}
    <div className="card panel"><QuestionComposer universities={universities} topics={topics} anonymous={!member} /></div>
  </div>;
}
