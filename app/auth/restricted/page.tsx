import Link from "next/link";
import { signOut } from "@/app/actions";
import { AuthPanel } from "@/components/auth-panel";
import { Button } from "@/components/ui/button";
import { session } from "@/lib/supabase/server";

export const metadata = { title: "Account restricted", robots: { index: false } };

export default async function RestrictedPage() {
  const member = await session();
  return <AuthPanel title="Account restricted" description="This account can’t participate in CampusRelay right now.">
    <Link className="text-link" href="/">Back to CampusRelay</Link>
    {member && <form action={signOut}><Button variant="outline">Log out</Button></form>}
  </AuthPanel>;
}
