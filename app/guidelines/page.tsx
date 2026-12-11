import { PageHeading } from "@/components/shared";

export const metadata = { title: "Community guidelines", alternates: { canonical: "/guidelines" } };
export default function Guidelines() {
  return <><PageHeading title="Community guidelines" description="Help make CampusRelay a welcoming place to ask about studying in Malaysia." /><div className="prose card panel">
    <h2>Share what you know</h2><p>Describe what happened to you and when. Name the university or office when it helps. For policy claims, link directly to a current official source.</p>
    <h2>Protect people’s privacy</h2><p>Leave out passport numbers, documents, application references, contact details and exact home addresses. Ask permission before telling someone else’s story.</p>
    <h2>Treat each other with respect</h2><p>Disagree with an answer without attacking its author. Harassment, discrimination, scams, promotional spam and impersonation may lead to removal or account restrictions.</p>
    <h2>Report a concern</h2><p>Log in and use the report control on a question or answer. A moderator can review the contribution, hide or restore it and record what they did.</p>
  </div></>;
}
