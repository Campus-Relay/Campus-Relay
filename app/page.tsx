import Image from "next/image";
import Link from "next/link";
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen, CheckCircle2, Compass,
  MapPin, MessageCircleQuestion, MessagesSquare, Plus, Search, ShieldCheck, Sparkles,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Empty, QuestionCard, ResourceCard, SectionHeading, TopicShortcuts, UniversityCard } from "@/components/shared";
import { statuses, topics } from "@/lib/catalog";
import { directory, officialResources, searchQuestions } from "@/lib/data";

export const metadata = { alternates: { canonical: "/" } };

const quickSearches = [
  { label: "EMGS student pass", q: "visa" },
  { label: "Campus housing", q: "housing" },
  { label: "Scholarships & fees", q: "scholarship" },
  { label: "First week checklist", q: "settled" },
];

const howItWorks = [
  {
    step: "01",
    title: "Ask in seconds",
    description: "Post a quick anonymous question that expires in 24 hours, or sign in to track replies and build your saved list.",
    href: "/ask",
    action: "Ask a question",
    icon: MessageCircleQuestion,
  },
  {
    step: "02",
    title: "Matched with campus Guides",
    description: "Questions are routed to verified seniors by university, topic expertise, and language so practical answers arrive faster.",
    href: "/board",
    action: "Browse live board",
    icon: MessagesSquare,
  },
  {
    step: "03",
    title: "Save verified knowledge",
    description: "Accepted answers live in the Knowledge Library alongside direct links to EMGS, Immigration, and MQA portals.",
    href: "/knowledge",
    action: "Open library",
    icon: BookOpen,
  },
];

export default async function Home() {
  const [recent, unanswered, resolved, universities, resources] = await Promise.all([
    searchQuestions(),
    searchQuestions({ status: "open" }),
    searchQuestions({ status: "resolved" }),
    directory(),
    officialResources(),
  ]);

  const campusCount = universities.length;
  const topicCount = topics.length;
  const featuredCampuses = universities.slice(0, 6);

  return (
    <div className="home">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-content">
          <p className="hero-label">
            <span><MapPin size={14} aria-hidden="true" /></span>
            For international students in Malaysia
          </p>
          <h1 id="hero-title">
            Studying abroad?<br />
            <em>You’re not on<br className="hero-break" /> your own.</em>
          </h1>
          <p className="hero-copy">
            Get practical answers from students who have already navigated visas, housing, and campus life across Malaysia.
          </p>

          <form action="/board" className="hero-search">
            <Search size={19} aria-hidden="true" />
            <input
              name="q"
              type="search"
              maxLength={150}
              placeholder="Search visas, housing, universities…"
              aria-label="Search questions"
            />
            <button type="submit" aria-label="Search questions">
              <ArrowRight size={20} aria-hidden="true" />
            </button>
          </form>

          <div className="hero-chips" aria-label="Popular searches">
            <span>Popular:</span>
            {quickSearches.map((item) => (
              <Link key={item.q} href={"/board?q=" + encodeURIComponent(item.q)} className="hero-chip">
                {item.label}
              </Link>
            ))}
          </div>

          <div className="hero-actions">
            <Link className={buttonVariants({ variant: "lime" })} href="/ask">
              <Plus size={18} aria-hidden="true" /> Ask a question
            </Link>
            <Link className="hero-secondary" href="/board">
              Explore the board <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
            <Link className="hero-secondary hero-secondary-muted" href="/knowledge">
              Knowledge library <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="hero-visual">
          <Image
            src="/images/campus-walk.webp"
            alt="Three friends talking as they walk through a sunlit university courtyard in Malaysia"
            fill
            preload
            sizes="(max-width: 565px) 95vw, (max-width: 900px) 46vw, 38vw"
          />
          <div className="hero-visual-scrim" aria-hidden="true" />
          <div className="hero-visual-badges">
            <span className="hero-caption">
              <ArrowDownRight size={17} aria-hidden="true" /> Knowledge that travels.
            </span>
            <span className="hero-stat-pill">
              <Sparkles size={14} aria-hidden="true" /> {campusCount} campuses · {topicCount} topic hubs
            </span>
          </div>
        </div>
      </section>

      <section className="home-section home-paths" aria-labelledby="how-it-works-heading">
        <div className="section-head">
          <div>
            <h2 id="how-it-works-heading">How CampusRelay works</h2>
            <p>Start with a question or jump straight into student-tested threads and official Malaysian portals.</p>
          </div>
          <Link className="text-link" href="/resources">Official links <ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
        <div className="paths-grid">
          {howItWorks.map(({ step, title, description, href, action, icon: Icon }) => (
            <Link key={step} href={href} className="path-card card">
              <div className="path-card-head">
                <span className="path-icon"><Icon size={19} aria-hidden="true" /></span>
                <span className="path-step">Step {step}</span>
              </div>
              <h3>{title}</h3>
              <p>{description}</p>
              <span className="path-link">{action} <ArrowRight size={15} aria-hidden="true" /></span>
            </Link>
          ))}
        </div>
      </section>

      <section className="home-section" aria-labelledby="topics-heading">
        <div className="section-head">
          <div>
            <h2 id="topics-heading">Explore by topic</h2>
            <p>Jump into the stage of your move that matters right now.</p>
          </div>
          <Link className="text-link" href="/board">Browse all questions <ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
        <TopicShortcuts />
      </section>

      <section className="home-section" aria-labelledby="community-heading">
        <div className="section-head">
          <div>
            <h2 id="community-heading">Live from the community</h2>
            <p>Follow active conversations across the three stages of our student question board.</p>
          </div>
          <Link className="text-link" href="/board">Open Kanban board <ArrowRight size={16} aria-hidden="true" /></Link>
        </div>

        <nav className="lane-jump-bar" aria-label="Jump to board columns">
          {(["open", "discussion", "resolved"] as const).map((lane) => (
            <Link key={lane} href={"/board?status=" + lane} className="lane-jump-pill card">
              <span className={"status-dot " + statuses[lane].dot} aria-hidden="true" />
              <span>{statuses[lane].title}</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          ))}
          <Link href="/knowledge" className="lane-jump-pill card">
            <CheckCircle2 size={14} aria-hidden="true" />
            <span>Accepted answers</span>
            <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </nav>

        {recent.unavailable ? (
          <Empty
            title="The community board is currently unavailable"
            description="You can still explore the university directory and official resources."
            compact
          />
        ) : recent.items.length ? (
          <div className="grid-3">
            {recent.items.slice(0, 3).map((question) => (
              <QuestionCard key={question.id} question={question} universities={universities} />
            ))}
          </div>
        ) : (
          <Empty
            title="Start the first conversation"
            description="Ask about studying or settling in Malaysia. Your question might help someone else, too."
            href="/ask"
            action="Ask a question"
            compact
          />
        )}
      </section>

      <section className="home-section">
        <SectionHeading
          title="Questions needing answers"
          description="Share what you learned firsthand to help a student arriving soon."
          href="/board?status=open"
          action="See open questions"
        />
        {unanswered.items.length ? (
          <div className="grid-3">
            {unanswered.items.slice(0, 3).map((question) => (
              <QuestionCard key={question.id} question={question} universities={universities} />
            ))}
          </div>
        ) : (
          <Empty
            title={unanswered.unavailable ? "Open questions are currently unavailable" : "No questions are waiting for an answer"}
            compact
          />
        )}
      </section>

      {resolved.items.length > 0 && (
        <section className="home-section">
          <SectionHeading
            title="Recently resolved"
            description="Threads with an accepted answer from students and campus Guides."
            href="/knowledge"
            action="Knowledge library"
          />
          <div className="grid-3">
            {resolved.items.slice(0, 3).map((question) => (
              <QuestionCard key={question.id} question={question} universities={universities} />
            ))}
          </div>
        </section>
      )}

      <section className="home-section">
        <SectionHeading
          title="Find your campus"
          description={`Explore discussions and campus links across ${campusCount} Malaysian universities.`}
          href="/universities"
          action={`View all ${campusCount} universities`}
        />
        <div className="grid-3">
          {featuredCampuses.map((university) => (
            <UniversityCard key={university.slug} university={university} />
          ))}
        </div>
      </section>

      <section className="contributor contributor-split" aria-labelledby="guide-cta-title">
        <div className="contributor-copy">
          <span className="contributor-eyebrow">
            <ShieldCheck size={15} aria-hidden="true" /> CampusRelay Guides
          </span>
          <h2 id="guide-cta-title">Be the senior you wish you had.</h2>
          <p>
            Help incoming students feel at home. Get matched with questions for your university, earn reputation for accepted answers, and build a lasting guide for the next cohort.
          </p>
          <div className="contributor-actions">
            <Link className={buttonVariants()} href="/auth?mode=register&guide=1">
              Become a guide <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
            <Link className={buttonVariants({ variant: "outline" })} href="/leaderboard">
              View leaderboard <Compass size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
        <div className="contributor-visual">
          <Image
            src="/images/campus-study.webp"
            alt="Students collaborating at an outdoor wooden table surrounded by greenery on a Malaysian campus"
            fill
            sizes="(max-width: 780px) 92vw, 420px"
          />
          <span className="contributor-photo-badge">Matched by campus & topic</span>
        </div>
      </section>

      <section className="home-section">
        <SectionHeading
          title="Official resources"
          description="Verified Malaysian agency portals for student passes, accreditation, and arrival prep."
          href="/resources"
          action={`View all ${resources.length} resources`}
        />
        <div className="grid-3">
          {resources.filter(({ category }) => category === "visas").slice(0, 3).map((resource) => (
            <ResourceCard key={resource.slug} resource={resource} />
          ))}
        </div>
      </section>
    </div>
  );
}
