import Link from "next/link";
import { cookies } from "next/headers";
import { AuthPanel } from "@/components/auth-panel";
import { buttonVariants } from "@/components/ui/button";
import { authPath, pendingEmailCookie } from "@/lib/auth-flow";
import { one, type SearchParams } from "@/lib/data";

export const metadata = { title: "Check your inbox", robots: { index: false, follow: false } };

export default async function CheckEmail({ searchParams }: { searchParams: SearchParams }) {
  const [params, cookieStore] = await Promise.all([searchParams, cookies()]);
  const email = cookieStore.get(pendingEmailCookie)?.value;
  const next = one(params.next);
  const guide = one(params.guide) === "1";
  const unverified = one(params.notice) === "unverified";
  return <AuthPanel title="Check your inbox" tone="email"
    description={unverified ? "Open the confirmation link from CampusRelay before signing in." : "Open the confirmation email to finish creating your account."}>
    {email && <p className="access-address">{email}</p>}
    <p className="muted">Check your spam folder if it hasn’t arrived after a minute.</p>
    <div className="access-links access-actions">
      <Link className={buttonVariants()} href={authPath("/auth", next, guide)}>Back to log in</Link>
      <Link className="text-link" href={authPath("/auth/resend", next, guide)}>Resend confirmation email</Link>
    </div>
  </AuthPanel>;
}
