import Link from "next/link";
import { PageHeading } from "@/components/shared";

export const metadata = { title: "Privacy notice", alternates: { canonical: "/privacy" } };
export default function Privacy() {
  return <><PageHeading title="Privacy notice" description="How the CampusRelay beta handles your information." /><div className="prose card panel">
    <p>This beta notice is pending legal review. The production operator’s contact details and retention schedule must be confirmed before opening registration.</p>
    <h2>Public information</h2><p>Display names, usernames, selected universities, bios, visible posts, sources and community reputation can be read without an account and may appear in search engines. Avoid posting sensitive personal information.</p>
    <h2>Account and activity information</h2><p>Supabase handles sign-in and email verification. CampusRelay stores your account preferences, expertise, votes, bookmarks, match notifications, reports and moderation history. We use this data to operate the board and match available contributors. Vercel hosts the application and may handle technical request logs.</p>
    <h2>Account controls</h2><p>Use <Link href="/settings">account settings</Link> to change your information, adjust notifications or request deletion. The operator can remove private account data and anonymize public contributions. Database backups may retain earlier copies under the operator’s retention schedule.</p>
  </div></>;
}
