import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Empty, PageHeading } from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import { ProfileBadges } from "@/components/profile-badges";
import { rank } from "@/lib/community";
import { database } from "@/lib/supabase/server";
import { one, type SearchParams } from "@/lib/data";

export const metadata = { title: "Leaderboard", alternates: { canonical: "/leaderboard" } };
export default async function Leaderboard({ searchParams }: { searchParams: SearchParams }) {
  const [params, db] = await Promise.all([searchParams, database()]);
  const recent = one(params.period) === "recent";
  const { data, error } = db ? await db.rpc("relay_leaderboard", { recent }) : { data: null, error: null };
  const people = (data ?? []) as { username: string; display_name: string; points: number }[];
  const { data: profiles } = db && people.length ? await db.from("profiles").select("username,profile_badges(badge)").in("username", people.map(({ username }) => username)) : { data: [] };
  const badges = new Map((profiles ?? []).map(({ username, profile_badges }) => [username, profile_badges.map(({ badge }) => badge)]));
  return <div className="narrow"><PageHeading title="Contributor leaderboard" description="Community ranks recognise contributions to CampusRelay. They do not represent academic or professional qualifications." />
    <nav className="status-tabs" aria-label="Leaderboard period"><Link href="/leaderboard" aria-current={!recent ? "page" : undefined} className={buttonVariants({ variant: !recent ? "default" : "outline" })}>All time</Link><Link href="/leaderboard?period=recent" aria-current={recent ? "page" : undefined} className={buttonVariants({ variant: recent ? "default" : "outline" })}>Last 30 days</Link></nav>
    {people.length ? <ol className="stack">{people.map((person, index) => <li className="card list-row" key={person.username}><div className="question-tags"><Link className="text-link" href={"/u/" + person.username}>{index + 1}. {person.display_name} <ArrowUpRight size={15} /></Link><ProfileBadges badges={badges.get(person.username) ?? []} /></div><span className="badge">{rank(person.points)} · {person.points} XP</span></li>)}</ol> : <Empty title={!db || error ? "The leaderboard is currently unavailable" : "No contributors have earned XP in this period yet"} />}
  </div>;
}
