import { QuestionComposer } from "@/components/question-composer";
import { PageHeading } from "@/components/shared";
import { requireMember } from "@/lib/access";
import { directory, topicDirectory } from "@/lib/data";

export const metadata = { title: "Ask a question", robots: { index: false, follow: false } };
export default async function AskPage() {
  await requireMember("/ask");
  const [universities, topics] = await Promise.all([directory(), topicDirectory()]);
  return <div className="narrow"><PageHeading title="Ask a question" description="Share where you’re in the process and what you’d like another student to help with." back={{ href: "/board", label: "Question board" }} /><div className="card panel"><QuestionComposer universities={universities} topics={topics} /></div></div>;
}
