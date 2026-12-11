import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { Empty, PageHeading, QuestionCard, SectionHeading } from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { directory, one, searchQuestions, topicDirectory, type SearchParams } from "@/lib/data";
import { database } from "@/lib/supabase/server";

type Props = { params: Promise<{ slug: string }>; searchParams: SearchParams };
export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const university = (await directory()).find((entry) => entry.slug === slug);
  return university ? { title: university.name, alternates: { canonical: "/universities/" + university.slug } } : { title: "University unavailable" };
}

export default async function UniversityHub({ params, searchParams }: Props) {
  const [{ slug }, search, universities, topics, db] = await Promise.all([params, searchParams, directory(), topicDirectory(), database()]);
  const university = universities.find((entry) => entry.slug === slug);
  if (!university) notFound();
  const topic = topics.find((entry) => entry.slug === one(search.topic))?.slug;
  const [questions, resolved, contributors] = university.id && db ? await Promise.all([
    searchQuestions({ university: university.id, topic }),
    searchQuestions({ university: university.id, topic, status: "resolved" }),
    db.from("profiles").select("username,display_name").eq("university_id", university.id).order("display_name").limit(15),
  ]) : [{ items: [], unavailable: true }, { items: [], unavailable: true }, null];
  return <>
    <PageHeading title={university.name} description={university.location} back={{ href: "/universities", label: "University directory" }}><a href={university.website} className={buttonVariants({ variant: "outline" })} target="_blank" rel="noopener noreferrer">Official website <ArrowUpRight size={16} /></a></PageHeading>
    <form className="filter-bar card narrow"><label>Topic<select name="topic" defaultValue={topic ?? ""}><option value="">All topics</option>{topics.map((entry) => <option key={entry.slug} value={entry.slug}>{entry.name}</option>)}</select></label><Button>Apply</Button></form>
    <section className="subsection"><SectionHeading title="Campus questions" href={"/board?university=" + slug} action="View on board" />
      {questions.items.length ? <div className="grid-3 list-grid">{questions.items.slice(0, 6).map((question) => <QuestionCard key={question.id} question={question} />)}</div> : <Empty title={questions.unavailable ? "Campus questions are currently unavailable" : "No matching questions for this campus"} compact />}
    </section>
    <section className="subsection"><SectionHeading title="Resolved questions" />{resolved.items.length ? <div className="grid-3 list-grid">{resolved.items.slice(0, 6).map((question) => <QuestionCard key={question.id} question={question} />)}</div> : <Empty title={resolved.unavailable ? "Resolved questions are currently unavailable" : "No resolved questions yet"} compact />}</section>
    <section className="subsection"><SectionHeading title="Campus members" />{contributors?.data?.length ? <div className="stack">{contributors.data.map((profile) => <Link className="card list-row" key={profile.username} href={"/u/" + profile.username}>{profile.display_name} <ArrowUpRight size={16} /></Link>)}</div> : <Empty title={db ? "No campus members to display" : "Campus member profiles are currently unavailable"} compact />}</section>
  </>;
}
