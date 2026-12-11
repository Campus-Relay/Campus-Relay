import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth-panel";
import { ProfileSetup } from "@/components/profile-setup";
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
  return <AuthPanel title="Make yourself at home" description="Make a profile so students know who they’re talking to." tone="profile">
    <ProfileSetup universities={universities} topics={topics} guide={one(params.guide) === "1"} next={next} />
  </AuthPanel>;
}
