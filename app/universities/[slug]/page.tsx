import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, BookOpen, CalendarDays, MapPin, Plus, Wallet } from "lucide-react";
import { CompareDock, CompareToggle } from "@/components/university-comparison";
import { CampusVisual } from "@/components/campus-visual";
import { Empty, QuestionCard, SectionHeading } from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { campusEvidence, planningBudget, type CampusFee } from "@/lib/campus-evidence";
import { dateLabel } from "@/lib/community";
import { directory, one, searchQuestions, topicDirectory, type SearchParams } from "@/lib/data";
import { database } from "@/lib/supabase/server";
import { queueUniversityReports, universityReports } from "@/lib/university-reports";
import "@/app/directory-pages.css";

type Props = { params: Promise<{ slug: string }>; searchParams: SearchParams };
const myr = new Intl.NumberFormat("en-MY");
const amount = (min: number, max: number) => `MYR ${myr.format(min)}–${myr.format(max)}`;

function Fee({ level, fee }: { level: string; fee: CampusFee }) {
  return <div><dt>{level}<p className="campus-fee-basis">{fee.note}</p></dt>
    <dd>{amount(fee.min, fee.max)} <small className="campus-fee-basis">/ {fee.unit}</small></dd></div>;
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const university = (await directory()).find((entry) => entry.slug === slug);
  return university ? { title: university.name, alternates: { canonical: "/universities/" + university.slug } } : { title: "University unavailable" };
}

export default async function UniversityHub({ params, searchParams }: Props) {
  const [{ slug }, search, universities, topics, db, reports] = await Promise.all([params, searchParams, directory(), topicDirectory(), database(), universityReports()]);
  const campus = universities.find((entry) => entry.slug === slug);
  if (!campus) notFound();
  const topic = topics.find((entry) => entry.slug === one(search.topic))?.slug;
  const evidence = Object.hasOwn(campusEvidence, slug) ? campusEvidence[slug] : undefined;
  const ai = campus.id ? reports?.get(campus.id) : undefined;
  queueUniversityReports([campus], reports);
  const [questions, resolved, contributors] = campus.id && db ? await Promise.all([
    searchQuestions({ university: campus.id, topic }),
    searchQuestions({ university: campus.id, topic, status: "resolved" }),
    db.from("profiles").select("username,display_name").eq("university_id", campus.id).order("display_name").limit(15),
  ]) : [{ items: [], unavailable: Boolean(db) }, { items: [], unavailable: Boolean(db) }, null];
  const ask = "/ask?university=" + encodeURIComponent(slug);
  const community = "/board?" + new URLSearchParams({ university: slug, ...(topic ? { topic } : {}) });

  return <>
    <Link href="/universities" className="back-link"><ArrowLeft size={15} aria-hidden="true" />University directory</Link>
    <section className="card campus-hero" aria-labelledby="campus-title">
      <CampusVisual campus={campus} />
      <div className="campus-hero-body">
        <div className="campus-hero-heading">
          <div><h1 id="campus-title">{campus.name}</h1><p className="campus-location"><MapPin size={15} aria-hidden="true" />{campus.location}</p></div>
          <div className="compare-campus-actions"><CompareToggle campus={campus} validSlugs={universities.map(({ slug }) => slug)} /><a href={campus.website} className={buttonVariants({ variant: "outline" })} target="_blank" rel="noopener noreferrer">Official website <ArrowUpRight size={16} aria-hidden="true" /></a></div>
        </div>
        {evidence && <dl className="campus-stats">
          <div><dt>Campus</dt><dd>{evidence.badge}</dd></div>
          <div><dt>Listed intake months</dt><dd>{evidence.intakeMonths.join(" · ")}</dd></div>
        </dl>}
      </div>
    </section>

    <section className="directory-section" aria-labelledby="campus-report-title">
      <div className="directory-section-heading">
        <h2 id="campus-report-title">{ai?.report ? "AI Report" : "Campus report"}</h2>
        {ai?.updatedAt && <p>AI overview refreshed <time dateTime={ai.updatedAt}>{dateLabel(ai.updatedAt)}</time> · CampusRelay source notes</p>}
        {!ai?.report && evidence && <p>CampusRelay source notes</p>}
      </div>
      {(ai?.overview ?? evidence?.overview) && <p className="muted">{ai?.overview ?? evidence?.overview}</p>}
      {evidence ? <>
        <div className="campus-report-grid">
          <article className="card campus-report-panel">
            <h3><Wallet size={19} aria-hidden="true" />Estimated tuition fees</h3>
            <dl className="campus-fees"><Fee level="Undergraduate" fee={evidence.undergraduate} /><Fee level="Postgraduate" fee={evidence.postgraduate} /></dl>
            <p>Selected programme examples. Ask admissions for the latest international quote, including tax, deposits and other charges.</p>
          </article>
          <article className="card campus-report-panel">
            <h3><BookOpen size={19} aria-hidden="true" />Courses and faculties</h3>
            {ai?.report && <p>{ai.report.courses}</p>}
            <ul className="campus-intakes" aria-label="Programme examples">{evidence.courses.map((course) => <li key={course} className="badge">{course}</li>)}</ul>
          </article>
          <article className="card campus-report-panel">
            <h3><CalendarDays size={19} aria-hidden="true" />Intakes and admissions</h3>
            <div className="campus-intakes">{evidence.intakeMonths.map((month) => <span className="badge" key={month}>{month}</span>)}</div>
            <p>{ai?.report?.admissions ?? evidence.admissions}</p>
          </article>
          <article className="card campus-report-panel">
            <h3><MapPin size={19} aria-hidden="true" />Campus life and living costs</h3>
            <p>{ai?.report?.campusLife ?? evidence.campusLife}</p>
            <p><strong>{amount(planningBudget.min, planningBudget.max)} / month</strong></p>
            <p>{planningBudget.note}</p>
          </article>
        </div>
        <nav className="campus-source-list" aria-label="Sources for the campus report">
          {[...evidence.sources, ...planningBudget.sources].map(({ label, url }) =>
            <a className="campus-source" href={url} key={url} target="_blank" rel="noopener noreferrer">{label}<ArrowUpRight size={13} aria-hidden="true" /></a>)}
        </nav>
      </> : <Empty title="Campus report coming soon" description="Use the official university site for admissions and fee information." compact />}
    </section>

    <section className="directory-section" aria-labelledby="campus-questions">
      <div className="section-head"><div><h2 id="campus-questions">Campus questions</h2><p>Discussions from the Question Board tagged with this university.</p></div>
        <Link href={ask} className={buttonVariants()}><Plus size={17} aria-hidden="true" />Ask a question about {campus.short}</Link></div>
      <form className="filter-bar card narrow"><label>Topic<select name="topic" defaultValue={topic ?? ""}><option value="">All topics</option>{topics.map((entry) => <option key={entry.slug} value={entry.slug}>{entry.name}</option>)}</select></label><Button>Apply</Button></form>
      {questions.items.length ? <div className="grid-3 list-grid">{questions.items.slice(0, 6).map((question) => <QuestionCard key={question.id} question={question} />)}</div>
        : <Empty title={questions.unavailable ? "Campus questions are currently unavailable" : "No matching questions for this campus"} compact />}
      <Link className="text-link" href={community}>View questions on the board <ArrowUpRight size={15} aria-hidden="true" /></Link>
    </section>
    {resolved.items.length > 0 && <section className="subsection">
      <SectionHeading title="Resolved questions" href={community + "&status=resolved"} action="View resolved questions" />
      <div className="grid-3 list-grid">{resolved.items.slice(0, 3).map((question) => <QuestionCard key={question.id} question={question} />)}</div>
    </section>}
    <section className="subsection"><SectionHeading title="Campus members" />{contributors?.data?.length ? <div className="stack">{contributors.data.map((profile) => <Link className="card list-row" key={profile.username} href={"/u/" + profile.username}>{profile.display_name} <ArrowUpRight size={16} aria-hidden="true" /></Link>)}</div> : <Empty title={db ? "No campus members to display" : "Campus member profiles are currently unavailable"} compact />}</section>
    <CompareDock campuses={universities} />
  </>;
}
