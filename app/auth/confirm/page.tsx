import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { PageHeading } from "@/components/shared";
import { destination } from "@/lib/access";
import { one, type SearchParams } from "@/lib/data";
import { database } from "@/lib/supabase/server";

export const metadata = { title: "Confirm your email", robots: { index: false, follow: false } };

async function confirm(token: string, next: string, guide: boolean) {
  "use server";
  const db = await database();
  if (!db || !token || token.length > 300) return { error: "This confirmation link is invalid or expired." };
  const { error } = await db.auth.verifyOtp({ token_hash: token, type: "email" });
  if (error) return { error: "This confirmation link could not be verified. Request a new confirmation email." };
  const params = new URLSearchParams({ next: destination(next) });
  if (guide) params.set("guide", "1");
  redirect("/onboarding?" + params.toString());
}

export default async function Confirm({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const token = one(params.type) === "email" ? one(params.token_hash) : "";
  return <div className="auth-card card panel">
    <PageHeading title="Confirm your email" description="Verify your address to finish creating your CampusRelay account." />
    {token && token.length <= 300 ? <ActionForm action={confirm.bind(null, token, one(params.next), one(params.guide) === "1")} submit="Confirm email" /> : <p className="notice error">This confirmation link is invalid or expired.</p>}
    <p className="subsection"><Link className="text-link" href="/auth/resend">Send a new confirmation email</Link></p>
  </div>;
}
