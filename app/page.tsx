import Image from "next/image";
import Link from "next/link";
import { ArrowDownRight, ArrowRight, ArrowUpRight, MapPin, Plus, Search } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Empty, QuestionCard, ResourceCard, SectionHeading, TopicShortcuts, UniversityCard } from "@/components/shared";
import { Reveal } from "@/components/reveal";
import { directory, officialResources, searchQuestions } from "@/lib/data";

export const metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const [recent, unanswered, universities, resources] = await Promise.all([
    searchQuestions(), searchQuestions({ status: "open" }), directory(), officialResources(),
  ]);
  return <div className="home">
    <Reveal><section className="hero" aria-labelledby="hero-title">
      <div className="hero-content">
        <p className="hero-label"><span><MapPin size={14} /></span> For international students in Malaysia</p>
        <h1 id="hero-title">Studying abroad?<br /><em>You’re not on<br className="hero-break" /> your own.</em></h1>
        <p className="hero-copy">Get practical answers from students who have already experienced the journey you’re about to begin.</p>
        <form action="/board" className="hero-search"><Search size={20} /><input name="q" type="search" maxLength={150} placeholder="What would you like to know?" aria-label="Search questions" /><button aria-label="Search questions"><ArrowRight size={21} /></button></form>
        <div className="hero-actions"><Link className={buttonVariants({ variant: "lime" })} href="/ask"><Plus size={19} /> Ask a question</Link><Link className="hero-secondary" href="/board">Explore the board <ArrowUpRight size={17} /></Link></div>
      </div>
      <div className="hero-visual">
        <Image src="/images/campus-walk.webp" alt="Three friends talking as they walk through a sunlit university courtyard in Malaysia" fill preload sizes="(max-width: 565px) 95vw, (max-width: 900px) 46vw, 36vw" />
        <span className="hero-caption"><ArrowDownRight size={18} /> Knowledge that travels.</span>
      </div>
    </section></Reveal>
    <section className="home-section"><SectionHeading title="Explore by topic" description="Find your starting point." href="/board" action="Browse all questions" /><TopicShortcuts /></section>
    <section className="home-section"><SectionHeading title="From the community" href="/board" action="Question board" />
      {recent.unavailable ? <Empty title="The community board is currently unavailable" description="You can still explore the university directory and official resources." compact /> : recent.items.length ? <div className="grid-3">{recent.items.slice(0, 3).map((question) => <QuestionCard key={question.id} question={question} universities={universities} />)}</div> : <Empty title="Start the first conversation" description="Ask about studying or settling in Malaysia. Your question might help someone else, too." href="/ask" action="Ask a question" compact />}
    </section>
    <section className="home-section"><SectionHeading title="Questions needing answers" description="Share what you learned firsthand." href="/board?status=open" action="See open questions" />
      {unanswered.items.length ? <div className="grid-3">{unanswered.items.slice(0, 3).map((question) => <QuestionCard key={question.id} question={question} universities={universities} />)}</div> : <Empty title={unanswered.unavailable ? "Open questions are currently unavailable" : "No questions are waiting for an answer"} compact />}
    </section>
    <section className="home-section"><SectionHeading title="Find your campus" href="/universities" action="View all universities" /><div className="grid-3">{universities.slice(0, 3).map((university) => <UniversityCard key={university.slug} university={university} />)}</div></section>
    <section className="contributor"><div><h2>Be the senior you wish you had.</h2><p>Help the next student feel at home. Share what you know as a founding CampusRelay guide.</p></div><Link className={buttonVariants()} href="/auth?mode=register&guide=1">Become a guide <ArrowUpRight size={17} /></Link></section>
    <section className="home-section"><SectionHeading title="Official resources" href="/resources" action="View all resources" /><div className="grid-3">{resources.slice(0, 3).map((resource) => <ResourceCard key={resource.slug} resource={resource} />)}</div></section>
  </div>;
}
