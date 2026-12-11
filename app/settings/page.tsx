import { ProfileForm } from "@/components/profile-form";
import { ProfileBadges } from "@/components/profile-badges";
import { PageHeading } from "@/components/shared";
import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { requestDeletion, signOut } from "@/app/actions";
import { requireMember } from "@/lib/access";
import { directory, ownProfile, topicDirectory } from "@/lib/data";

export const metadata = { title: "Account settings", robots: { index: false, follow: false } };
export default async function Settings() {
  const member = await requireMember("/settings");
  const [profile, universities, topics, prefs, expertise, granted] = await Promise.all([
    ownProfile(), directory(), topicDirectory(),
    member.db.from("user_preferences").select("*").eq("user_id", member.id).maybeSingle(),
    member.db.from("expertise").select("topic_slug").eq("user_id", member.id),
    member.db.from("profile_badges").select("badge").eq("user_id", member.id),
  ]);
  const badges = (granted.data ?? []).map(({ badge }) => badge);
  return <div className="narrow"><PageHeading title="Account settings" description="Edit your public profile and choose how CampusRelay notifies you." />
    <div className="card panel"><ProfileForm settings profile={profile} preferences={prefs.data} expertise={(expertise.data ?? []).map(({ topic_slug }) => topic_slug)} universities={universities} topics={topics} /></div>
    <section className="card panel subsection"><h2>Your badges</h2>
      {badges.length ? <><p className="muted">Moderators grant these badges. They show next to your name on questions and answers.</p><div className="question-tags badge-list"><ProfileBadges badges={badges} /></div></> : <p className="muted">You have no badges yet. A moderator grants badges to verified and experienced guides.</p>}
    </section>
    <section className="card panel subsection"><h2>Account access</h2><div className="row-actions"><form action={signOut}><Button variant="outline">Log out</Button></form></div></section>
    <section className="card panel subsection"><h2>Account deletion</h2><p className="muted">Request deletion of your account. Published contributions can be anonymized. A CampusRelay operator processes the request.</p>
      {prefs.data?.deletion_requested_at ? <p className="notice" role="status">Your request has been recorded.</p> : <details className="disclosure"><summary>Request deletion</summary><ActionForm action={requestDeletion} submit="Record deletion request"><label className="checkbox"><input required type="checkbox" name="confirm" />I want CampusRelay to process my account deletion request.</label></ActionForm></details>}
    </section>
  </div>;
}
