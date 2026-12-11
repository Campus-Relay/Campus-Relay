import Link from "next/link";
import { ArrowRight, MapPin } from "lucide-react";
import { CompareDock, CompareToggle } from "@/components/university-comparison";
import { CampusVisual } from "@/components/campus-visual";
import { Empty, PageHeading } from "@/components/shared";
import { campusEvidence } from "@/lib/campus-evidence";
import { directory } from "@/lib/data";
import { queueUniversityReports, universityReports } from "@/lib/university-reports";
import "@/app/directory-pages.css";

export const metadata = { title: "Universities", alternates: { canonical: "/universities" } };

export default async function UniversitiesPage() {
  const [universities, reports] = await Promise.all([directory(), universityReports()]);
  queueUniversityReports(universities, reports);
  return <>
    <PageHeading title="University directory" description="Compare campuses, costs and intakes, then see what students are asking." />
    {universities.length ? <ul className="directory-grid" id="campus-directory">{universities.map((campus) => {
      const evidence = Object.hasOwn(campusEvidence, campus.slug) ? campusEvidence[campus.slug] : undefined;
      const generated = campus.id ? reports?.get(campus.id)?.overview : null;
      const overview = generated ?? evidence?.overview;
      return <li className="directory-list-item" key={campus.slug}>
        <Link href={"/universities/" + campus.slug} className="card directory-card campus-card">
          <CampusVisual campus={campus} />
          <div className="directory-card-body">
            <div className="directory-card-title"><h2>{campus.name}</h2></div>
            <div className="kanban-tags"><span className="campus-location"><MapPin size={14} aria-hidden="true" />{campus.location}</span>{evidence && <span className="badge">{evidence.badge}</span>}</div>
            {overview && <div className="campus-overview"><strong>{generated ? "AI Overview" : "Campus overview"}</strong><p>{overview}</p></div>}
            <span className="campus-card-action">View Campus &amp; AI Report <ArrowRight size={17} aria-hidden="true" /></span>
          </div>
        </Link>
        <CompareToggle campus={campus} validSlugs={universities.map(({ slug }) => slug)} />
      </li>;
    })}</ul> : <Empty title="No campuses are listed yet" description="You can still browse questions from across Malaysia." href="/board" action="Explore discussions" />}
    <CompareDock campuses={universities} />
  </>;
}
