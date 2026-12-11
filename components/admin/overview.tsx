import Link from "next/link";
import { publishStarterDiscussions, saveFounderNote } from "@/app/admin/actions";
import { ActionForm } from "@/components/action-form";
import starterDiscussions from "@/content/starter-discussions.json";
import type { AdminDb } from "./types";

const stats = [
  ["members", "Members", "/admin?tab=users"],
  ["pending_questions", "Questions to review", "/admin?kind=question"],
  ["pending_answers", "Answers to review", "/admin?kind=answer"],
  ["pending_comments", "Comments to review", "/admin?kind=comment"],
  ["open_reports", "Open reports", "/admin?tab=reports"],
  ["starter_discussions", "Published starter discussions", "/board"],
] as const;

export async function AdminOverview({ db }: { db: AdminDb }) {
  const [overview, welcome] = await Promise.all([
    db.rpc("relay_admin_overview"),
    db.from("site_messages").select("title,body").eq("id", "founder-welcome").single(),
  ]);
  if (overview.error || welcome.error) throw new Error("Could not load site controls");
  return <section className="admin-stack" aria-label="Overview and controls">
    <div className="admin-overview-grid">{stats.map(([key, label, href]) =>
      <Link className="card admin-overview-stat" href={href} key={key}><strong>{Number(overview.data[key]).toLocaleString("en")}</strong><span>{label}</span></Link>
    )}</div>
    <article className="card admin-entry">
      <h2>Moderation and matching</h2>
      <p className="muted">Check the moderation provider and database connection, or review submissions waiting for a decision.</p>
      <div className="row-actions"><a href="/api/health/ai" className="text-link">Check AI health</a><Link href="/admin?kind=question" className="text-link">Open moderation queue</Link></div>
    </article>
    <article className="card admin-entry">
      <h2>Founder welcome</h2>
      <p className="muted">Members see this note in their dashboard and notifications after signing in.</p>
      <ActionForm action={saveFounderNote} submit="Save welcome message">
        <label className="field">Title<input name="title" defaultValue={welcome.data.title} minLength={5} maxLength={100} required /></label>
        <label className="field">Message<textarea name="body" defaultValue={welcome.data.body} minLength={20} maxLength={2000} rows={7} required /></label>
      </ActionForm>
    </article>
    <article className="card admin-entry">
      <h2>Starter discussion collection</h2>
      <p className="muted">{starterDiscussions.length} editorial discussions. The collection includes {starterDiscussions.filter(({ answer }) => answer).length} answers and four questions for members to answer.</p>
      <ActionForm action={publishStarterDiscussions} submit="Publish missing starters">
        <p className="muted">Existing discussions and moderation decisions are preserved when you publish the collection again.</p>
      </ActionForm>
    </article>
  </section>;
}
