import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { AuthPanel } from "@/components/auth-panel";
import { authPath, confirmationLink, pendingEmailCookie } from "@/lib/auth-flow";
import { one, type SearchParams } from "@/lib/data";
import { database, session } from "@/lib/supabase/server";

export const metadata = { title: "Confirm your email", robots: { index: false, follow: false } };

async function confirm(token: string, next: string, guide: boolean) {
  "use server";
  const db = await database();
  if (!db) return { error: "Email confirmation is unavailable right now. Please try again soon." };
  const { data, error } = await db.auth.verifyOtp({ token_hash: token, type: "email" });
  if (error || !data.session) redirect(authPath("/auth", next, guide, { notice: "email-link" }));
  (await cookies()).delete(pendingEmailCookie);
  redirect(authPath("/onboarding", next, guide));
}

export default async function Confirm({ searchParams }: { searchParams: SearchParams }) {
  const [params, member] = await Promise.all([searchParams, session()]);
  const next = one(params.next);
  const guide = one(params.guide) === "1";
  if (member) redirect(authPath("/onboarding", next, guide));
  const link = confirmationLink(new URLSearchParams({
    code: one(params.code), token_hash: one(params.token_hash), type: one(params.type),
  }));
  if (link?.type === "code") redirect(authPath("/auth/confirm/session", next, guide, { code: link.value }));
  if (link?.type !== "hash") redirect(authPath("/auth", next, guide, { notice: "email-link" }));
  const signingIn = one(params.intent) === "login";
  return <AuthPanel title={signingIn ? "Log in to CampusRelay" : "Confirm your email"} description={signingIn ? "Continue to sign in with your one-time link." : "One last step to finish joining CampusRelay."} tone="email">
    <ActionForm action={confirm.bind(null, link.value, next, guide)} submit={signingIn ? "Continue to log in" : "Confirm and continue"} pendingLabel="Confirming…" />
    <div className="access-links"><Link className="text-link" href={authPath("/auth", next, guide)}>Already confirmed? Log in</Link></div>
  </AuthPanel>;
}
