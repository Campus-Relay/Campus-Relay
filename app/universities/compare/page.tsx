import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { CampusVisual } from "@/components/campus-visual";
import { PageHeading } from "@/components/shared";
import { campusEvidence, planningBudget, type CampusFee } from "@/lib/campus-evidence";
import { directory, one, searchQuestions, topicDirectory, type SearchParams } from "@/lib/data";
import { database } from "@/lib/supabase/server";
import { universityComparisonSummary } from "@/lib/university-comparison-summary";
import { universityReports } from "@/lib/university-reports";
import "@/app/directory-pages.css";

export const metadata = { title: "Compare universities", robots: { index: false } };
const ranks: Record<string, [string, string, string?]> = {
  apu: ["528", "asia-pacific-university-technology-innovation-apu-malaysia"],
  inti: ["=406", "inti-international-university"],
  monash: ["31", "monash-university", "Parent institution"],
  sunway: ["=354", "sunway-university"],
  taylors: ["272", "taylors-university"],
  ucsi: ["282", "ucsi-university"],
  um: ["56", "universiti-malaya-um"],
};
const number = new Intl.NumberFormat("en-MY");
const english: Partial<Record<string, { example: string; url: string }>> = {
  apu: { example: "IELTS 5.0–5.5 for selected computing degrees", url: "https://training.apu.edu.my/english-requirements" },
  monash: { example: "IELTS Academic 6.5 overall with 6.0 in each band for standard entry. Some courses have higher requirements.", url: "https://www.monash.edu.my/study/entry-requirements/english/tests" },
};
function range(min: number, max: number) { return `MYR ${number.format(min)}–${number.format(max)}`; }
function fee(value?: CampusFee) {
  return value ? <><strong>{range(value.min, value.max)} / {value.unit}</strong><small>{value.note}</small></> : "Published estimate unavailable";
}

export default async function CompareUniversities({ searchParams }: { searchParams: SearchParams }) {
  const [params, all, reports, topics, db] = await Promise.all([searchParams, directory(), universityReports(), topicDirectory(), database()]);
  const requested = [...new Set(one(params.campuses).slice(0, 250).split(","))].slice(0, 3);
  const campuses = requested.flatMap((slug) => all.find((campus) => campus.slug === slug) ?? []);
  const back = <Link className="back-link" href="/universities#campus-directory"><ArrowLeft size={16} aria-hidden="true" /> Back to universities</Link>;
  if (campuses.length < 2) return <>{back}<PageHeading title="Compare universities" description="Select two or three campuses from the university directory." /></>;
  const insightRequest = universityComparisonSummary(campuses.map(({ slug }) => slug));
  const data = await Promise.all(campuses.map(async (campus) => {
    const evidence = Object.hasOwn(campusEvidence, campus.slug) ? campusEvidence[campus.slug] : undefined;
    const ai = campus.id ? reports?.get(campus.id) : undefined;
    const [questions, guides] = campus.id && db ? await Promise.all([
      searchQuestions({ university: campus.id, sort: "helpful" }),
      db.rpc("relay_campus_active_guides", { campus: campus.id }),
    ]) : [null, null];
    const counts = new Map<string, number>();
    for (const question of questions?.items ?? []) {
      if (question.answer_count > 0) counts.set(question.primary_topic, (counts.get(question.primary_topic) ?? 0) + question.answer_count);
    }
    const topTopics = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3)
      .map(([slug]) => topics.find((topic) => topic.slug === slug)?.name ?? slug);
    return { campus, evidence, ai, topTopics, guides: guides?.error ? null : guides?.data };
  }));
  const insight = await insightRequest;

  function row(label: string, render: (entry: typeof data[number]) => ReactNode) {
    return <tr><th scope="row">{label}</th>{data.map((entry) => <td key={entry.campus.slug}>{render(entry)}</td>)}</tr>;
  }
  return <div className="compare-page">
    {back}
    <PageHeading title="Compare universities" description="Compare published campus facts and CampusRelay community activity side by side." />
    {insight && <section className="compare-insight card" aria-labelledby="compare-insight-title">
      <h2 id="compare-insight-title">AI comparison</h2><p>{insight.join(" ")}</p>
    </section>}
    <div className="compare-matrix" role="region" aria-label="University comparison matrix, scroll horizontally for more campuses" tabIndex={0}>
      <table>
        <thead><tr><th scope="col">At a glance</th>{data.map(({ campus }) => {
          const rank = Object.hasOwn(ranks, campus.slug) ? ranks[campus.slug] : undefined;
          return <th scope="col" key={campus.slug}><CampusVisual campus={campus} />
            <Link href={`/universities/${campus.slug}`}>{campus.name}</Link><small>{campus.location}</small>
            {rank && <a className="text-link" href={`https://www.topuniversities.com/universities/${rank[1]}`}>QS 2027 #{rank[0]}{rank[2] ? ` · ${rank[2]}` : ""}</a>}
          </th>;
        })}</tr></thead>
        <tbody>
          <tr className="compare-group"><th colSpan={data.length + 1}>Campus strengths</th></tr>
          {row("AI overview", ({ ai, evidence }) => ai?.overview ?? evidence?.overview ?? "Overview unavailable")}
          {row("Standout programmes", ({ evidence }) => evidence?.courses.join(" · ") ?? "See the campus website")}
          <tr className="compare-group"><th colSpan={data.length + 1}>Tuition and living costs</th></tr>
          {row("Undergraduate", ({ evidence }) => fee(evidence?.undergraduate))}
          {row("Postgraduate", ({ evidence }) => fee(evidence?.postgraduate))}
          {row("Monthly living cost", () => <><strong>{range(planningBudget.min, planningBudget.max)}</strong><small>Malaysia-wide planning estimate</small></>)}
          <tr className="compare-group"><th colSpan={data.length + 1}>Intakes and requirements</th></tr>
          {row("Intake months", ({ evidence }) => evidence?.intakeMonths.join(" · ") ?? "Check with admissions")}
          {row("English and IELTS", ({ campus }) => {
            const details = Object.hasOwn(english, campus.slug) ? english[campus.slug] : undefined;
            return <a className="text-link" href={details?.url ?? campus.website}>{details?.example ?? "Check the programme’s published English requirements"}</a>;
          })}
          {row("Admissions notes", ({ ai, evidence }) => ai?.report?.admissions ?? evidence?.admissions ?? "Check with admissions")}
          {row("EMGS student pass", () => <a className="text-link" href="https://educationmalaysia.gov.my/get-in-touch/faq">14 working days for complete applications under the EMGS charter. Actual timing varies.</a>)}
          <tr className="compare-group"><th colSpan={data.length + 1}>Location and campus life</th></tr>
          {row("Campus and commute", ({ ai, evidence, campus }) => <>{ai?.report?.campusLife ?? evidence?.campusLife ?? campus.location}<small><Link className="text-link" href="/resources?category=housing">Housing resources</Link> · <Link className="text-link" href="/resources?category=transport">Transport resources</Link></small></>)}
          <tr className="compare-group"><th colSpan={data.length + 1}>CampusRelay community</th></tr>
          {row("Top answered topics", ({ campus, topTopics }) => <><span>{topTopics.join(" · ") || "No answered topics to display"}</span><small><Link className="text-link" href={`/board?university=${campus.slug}`}>Browse campus discussions</Link></small></>)}
          {row("Active student guides", ({ guides }) => guides == null ? "Guide count unavailable" : `${guides} available in the past 30 days`)}
          {row("Community rating", () => "Ratings are not collected")}
          {row("Sources", ({ campus, evidence }) => <ul>{(evidence?.sources ?? []).map(({ label, url }) => <li key={url}><a className="text-link" href={url}>{label}</a></li>)}<li><Link className="text-link" href={`/universities/${campus.slug}`}>Full campus report</Link></li></ul>)}
        </tbody>
      </table>
    </div>
    <p className="muted">Tuition examples may be annual or for the whole programme. Rankings use the QS 2027 institution listing. Topic activity reflects the displayed public question sample.</p>
  </div>;
}
