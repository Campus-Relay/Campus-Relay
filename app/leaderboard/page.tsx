import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Empty, PageHeading } from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import { rank } from "@/lib/community";
import { database } from "@/lib/supabase/server";
import { one, type SearchParams } from "@/lib/data";

export const metadata = { title: "Leaderboard", alternates: { canonical: "/leaderboard" } };
export default async function Leaderboard({ searchParams }: { searchParams: SearchParams }) {
  const [params, db] = await Promise.all([searchParams, database()]);
  const recent = one(params.period) === "recent";
  const { data, error } = db ? await db.rpc("relay_leaderboard", { recent }) : { data: null, error: null };
  return <div className="narrow"><PageHeading title="Contributor leaderboard" description="Community ranks recognise contributions to CampusRelay. They do not represent academic or professional qualifications." />
    <nav className="status-tabs" aria-label="Leaderboard period"><Link href="/leaderboard" aria-current={!recent ? "page" : undefined} className={buttonVariants({ variant: !recent ? "default" : "outline" })}>All time</Link><Link href="/leaderboard?period=recent" aria-current={recent ? "page" : undefined} className={buttonVariants({ variant: recent ? "default" : "outline" })}>Last 30 days</Link></nav>
    {data?.length ? <ol className="stack">{(data as { username: string; display_name: string; points: number }[]).map((person, index) => <li className="card list-row" key={person.username}><Link className="text-link" href={"/u/" + person.username}>{index + 1}. {person.display_name} <ArrowUpRight size={15} /></Link><span className="badge">{rank(person.points)} · {person.points} XP</span></li>)}</ol> : <Empty title={!db || error ? "The leaderboard is currently unavailable" : "No contributors have earned XP in this period yet"} />}
  </div>;
}
