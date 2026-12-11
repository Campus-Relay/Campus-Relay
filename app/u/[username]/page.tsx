import Link from "next/link";
import { notFound } from "next/navigation";
import { Empty, PageHeading, QuestionCard, SectionHeading } from "@/components/shared";
import { rank } from "@/lib/community";
import { database } from "@/lib/supabase/server";
import { directory, questionFields, type Question } from "@/lib/data";

type Props = { params: Promise<{ username: string }> };
export async function generateMetadata({ params }: Props) {
  const { username } = await params;
  return { title: "@" + username, alternates: { canonical: "/u/" + username } };
}

export default async function PublicProfile({ params }: Props) {
  const [{ username }, db, universities] = await Promise.all([params, database(), directory()]);
  if (!db || !/^[a-z0-9_]{3,24}$/.test(username)) notFound();
  const { data: profile } = await db.from("profiles").select("id,username,display_name,bio,university_id").eq("username", username).maybeSingle();
  if (!profile) notFound();
  const [points, questions] = await Promise.all([
    db.rpc("relay_leaderboard", { recent: false, username_value: username }),
    db.from("questions").select(questionFields).eq("author_id", profile.id).eq("moderation_status", "approved").is("hidden_at", null).is("deleted_at", null).order("created_at", { ascending: false }).limit(6),
  ]);
  const university = universities.find(({ id }) => id && id === profile.university_id);
  const xp = Number(points.data?.[0]?.points ?? 0);
  return <><PageHeading title={profile.display_name} description={"@" + profile.username} />
    <div className="card panel narrow"><span className="badge">{rank(xp)} · {xp} XP</span>{university && <p className="mt-2"><Link className="text-link" href={"/universities/" + university.slug}>{university.name}</Link></p>}{profile.bio && <p className="question-body">{profile.bio}</p>}</div>
    <section className="subsection"><SectionHeading title="Recent questions" />{questions.data?.length ? <div className="grid-3 list-grid">{(questions.data as Question[]).map((question) => <QuestionCard key={question.id} question={question} universities={universities} />)}</div> : <Empty title="No public questions yet" />}</section>
  </>;
}
