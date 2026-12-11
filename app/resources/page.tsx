import Link from "next/link";
import { ArrowUpRight, BadgeCheck, Building2, CalendarDays, CarFront, Globe2, IdCard, LayoutGrid } from "lucide-react";
import { Empty, PageHeading } from "@/components/shared";
import { dateLabel } from "@/lib/community";
import { officialResources, one, type SearchParams } from "@/lib/data";
import { resourceCategories, type OfficialResource } from "@/lib/resources";
import "@/app/directory-pages.css";

const icons = { visas: IdCard, housing: Building2, transport: CarFront };
const serviceNotes: Record<string, string> = { socar: "Service ended", trevo: "Bookings closed" };

function ResourceListing({ resource }: { resource: OfficialResource }) {
  const Icon = icons[resource.category];
  const domain = new URL(resource.url).hostname.replace(/^www\./, "");
  return <li className="directory-list-item">
    <a className="card directory-card resource-listing" href={resource.url} target="_blank" rel="noopener noreferrer">
      <div className={"directory-visual directory-visual-" + resource.category}>
        <span className="directory-visual-icon"><Icon size={26} strokeWidth={1.65} aria-hidden="true" /></span>
        <span className="directory-domain"><Globe2 size={13} aria-hidden="true" />{domain}</span>
      </div>
      <div className="directory-card-body">
        <div className="directory-card-title"><h3>{resource.name}</h3><ArrowUpRight size={17} aria-hidden="true" /></div>
        <p>{resource.description}</p>
        {serviceNotes[resource.slug] && <span className="directory-service-note">{serviceNotes[resource.slug]}</span>}
        <div className="directory-card-meta">
          <span><BadgeCheck size={15} aria-hidden="true" />Verified official link</span>
          {resource.checked_on && <span><CalendarDays size={14} aria-hidden="true" />Link checked <time dateTime={resource.checked_on}>{dateLabel(resource.checked_on)}</time></span>}
        </div>
      </div>
    </a>
  </li>;
}

export const metadata = { title: "Official resources", alternates: { canonical: "/resources" } };

export default async function Resources({ searchParams }: { searchParams: SearchParams }) {
  const [resources, params] = await Promise.all([officialResources(), searchParams]);
  const selected = resourceCategories.find(({ id }) => id === one(params.category));
  const groups = selected ? [selected] : resourceCategories;
  return <>
    <PageHeading title="Official resources" description="Go straight to Malaysian agencies and providers for student passes, housing and transport." />
    <nav className="directory-filters" aria-label="Resource categories">
      <Link href="/resources" aria-current={selected ? undefined : "page"}><LayoutGrid size={16} aria-hidden="true" />All</Link>
      {resourceCategories.map(({ id, label }) => {
        const Icon = icons[id];
        return <Link key={id} href={"/resources?category=" + id} aria-current={selected?.id === id ? "page" : undefined}><Icon size={16} aria-hidden="true" />{label}</Link>;
      })}
    </nav>
    {groups.map(({ id, label, description }) => {
      const entries = resources.filter((entry) => entry.category === id);
      return <section key={id} className="directory-section" aria-labelledby={"resources-" + id}>
        <div className="directory-section-heading"><h2 id={"resources-" + id}>{label}</h2><p>{description}</p></div>
        {entries.length ? <ul className="directory-grid">{entries.map((entry) => <ResourceListing key={entry.slug} resource={entry} />)}</ul>
          : <Empty title="No links in this category yet" compact />}
      </section>;
    })}
  </>;
}
