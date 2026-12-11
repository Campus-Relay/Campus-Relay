import { redirect } from "next/navigation";
import { ProfileForm } from "@/components/profile-form";
import { PageHeading } from "@/components/shared";
import { destination, requireMember } from "@/lib/access";
import { directory, one, ownProfile, topicDirectory, type SearchParams } from "@/lib/data";

export const metadata = { title: "Set up your profile", robots: { index: false, follow: false } };
export default async function Onboarding({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = destination(one(params.next));
  await requireMember(next, false);
  const profile = await ownProfile();
  if (profile) redirect(next);
  const [universities, topics] = await Promise.all([directory(), topicDirectory()]);
  return <div className="narrow"><PageHeading title="Make yourself at home" description="Tell us where you are in your student journey and what you want to talk about." /><div className="card panel"><ProfileForm profile={null} preferences={null} expertise={[]} universities={universities} topics={topics} guide={one(params.guide) === "1"} next={next} /></div></div>;
}
