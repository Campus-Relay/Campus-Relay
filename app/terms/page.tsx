import Link from "next/link";
import { PageHeading } from "@/components/shared";

export const metadata = { title: "Terms of use", alternates: { canonical: "/terms" } };
export default function Terms() {
  return <><PageHeading title="Terms of use" description="Conditions for participating in the CampusRelay beta." /><div className="prose card panel">
    <p>These beta terms are pending legal review. The production operator will confirm final terms before opening registration.</p>
    <h2>Using CampusRelay</h2><p>Follow the <Link href="/guidelines">community guidelines</Link>, use an account you control and post material you have permission to share. By posting, you allow CampusRelay to display your contribution and make it available through the board and library.</p>
    <h2>Relying on information</h2><p>CampusRelay is a student community. Use the appropriate university or government agency to verify current requirements. Community answers, source links and badges cannot guarantee approval, eligibility or processing times.</p>
    <h2>Moderation</h2><p>CampusRelay may hide content and restrict accounts to protect the community. You can report a question or answer through the board.</p>
  </div></>;
}
