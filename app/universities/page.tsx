import { Empty, PageHeading, UniversityCard } from "@/components/shared";
import { directory } from "@/lib/data";

export const metadata = { title: "Universities", alternates: { canonical: "/universities" } };
export default async function UniversitiesPage() {
  const universities = await directory();
  return <><PageHeading title="University directory" description="Find your campus and see what students are asking." />{universities.length ? <div className="grid-3 list-grid">{universities.map((university) => <UniversityCard key={university.slug} university={university} />)}</div> : <Empty title="The university directory is empty" />}</>;
}
