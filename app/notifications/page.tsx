import Link from "next/link";
import { readNotification } from "@/app/actions";
import { Empty, PageHeading } from "@/components/shared";
import { FounderNote } from "@/components/founder-note";
import { Button } from "@/components/ui/button";
import { requireMember } from "@/lib/access";
import { relativeDate } from "@/lib/community";

export const metadata = { title: "Notifications", robots: { index: false, follow: false } };
export default async function Notifications() {
  const { db, id } = await requireMember("/notifications");
  const notices = await db.from("notifications").select("id,question_id,kind,created_at,read_at").eq("recipient_id", id).order("created_at", { ascending: false }).limit(50);
  if (notices.error) throw new Error("Could not load notifications");
  const ids = notices.data.map(({ question_id }) => question_id);
  const { data } = ids.length ? await db.from("questions").select("id,slug,title").in("id", ids).eq("moderation_status", "approved").is("hidden_at", null).is("deleted_at", null) : { data: [] };
  const questions = new Map((data ?? []).map((question) => [question.id, question]));
  const visible = notices.data.filter(({ question_id }) => questions.has(question_id));
  return <div className="narrow"><PageHeading title="Notifications" description="Read your welcome note and see questions matched to your expertise.">
    {visible.some(({ read_at }) => !read_at) && <form action={readNotification.bind(null, null)}><Button variant="outline">Mark all as read</Button></form>}
  </PageHeading><FounderNote db={db} id={id} full />{visible.length ? <div className="stack">{visible.map((notice) => {
    const question = questions.get(notice.question_id)!;
    return <div className="card list-row" key={notice.id}><div><span className="badge">{notice.kind === "match_followup" ? "Reminder · Needs answer" : notice.read_at ? "Matched question" : "New match"}</span><p><Link className="text-link" href={"/q/" + question.slug}>{question.title}</Link></p><time className="muted" dateTime={notice.created_at}>{relativeDate(notice.created_at)}</time></div>
      {!notice.read_at && <form action={readNotification.bind(null, notice.id)}><Button variant="outline" size="sm">Mark as read</Button></form>}</div>;
  })}</div> : <Empty title="No new matches" description="New contributor matches will appear here." />}</div>;
}
