import { PageHeading, ResourceCard } from "@/components/shared";
import { dateLabel } from "@/lib/community";
import { officialResources } from "@/lib/data";

export const metadata = { title: "Official resources", alternates: { canonical: "/resources" } };
export default async function Resources() {
  const resources = await officialResources();
  return <><PageHeading title="Official resources" description="Go directly to Malaysian agencies and official education services for current requirements." />
    <div className="grid-3 list-grid">{resources.map((resource) => <div className="stack" key={resource.slug}><ResourceCard resource={resource} />{resource.checked_on && <p className="muted">Link checked {dateLabel(resource.checked_on)}</p>}</div>)}</div>
  </>;
}
