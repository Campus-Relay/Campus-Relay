import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth-panel";
import { CredentialsForm } from "@/components/credentials-form";
import { authPath, destination, pendingEmailCookie } from "@/lib/auth-flow";
import { backendConfigured } from "@/lib/supabase/config";
import { session } from "@/lib/supabase/server";
import { one, type SearchParams } from "@/lib/data";

export const metadata = { title: "Log in", robots: { index: false, follow: false } };

export default async function AuthPage({ searchParams }: { searchParams: SearchParams }) {
  const [params, member, cookieStore] = await Promise.all([searchParams, session(), cookies()]);
  const register = one(params.mode) === "register";
  const guide = one(params.guide) === "1";
  const next = destination(one(params.next));
  if (member) redirect(authPath("/onboarding", next, guide));
  const email = cookieStore.get(pendingEmailCookie)?.value ?? "";
  const fromEmail = one(params.notice) === "email-link" || one(params.error) === "confirmation";
  const toggle = authPath("/auth", next, guide, register ? undefined : { mode: "register" });
  return <AuthPanel title={register ? (guide ? "Become a guide" : "Join CampusRelay") : "Welcome back"}
    description={register ? "Get advice from students in Malaysia and pass on what you learn." : "Pick up where you left off."}
    back={{ href: "/board", label: "Browse discussions" }}>
    {fromEmail && <p className="notice" role="status">If you’ve clicked the link in your email, try logging in to continue. Still waiting to confirm? <Link href={authPath("/auth/resend", next, guide)}>Send a new link</Link>.</p>}
    {backendConfigured ? <CredentialsForm key={String(register)} register={register} guide={guide} next={next} initialEmail={email}>
      {register && <p className="muted">By joining, you agree to the <Link className="text-link" href="/terms">terms of use</Link>.</p>}
    </CredentialsForm> : <p className="notice" role="status">Sign-in is currently unavailable. You can still browse the public pages.</p>}
    <div className="access-links">
      <p>{register ? "Already have an account?" : "New here?"} <Link className="text-link" href={toggle}>{register ? "Log in" : "Create an account"}</Link></p>
      {!register && !fromEmail && backendConfigured && <Link className="text-link" href={authPath("/auth/resend", next, guide)}>Resend confirmation email</Link>}
      {!register && backendConfigured && process.env.EMAIL_SIGN_IN_ENABLED === "1" && <Link className="text-link" href={authPath("/auth/email-link", next)}>Email me a sign-in link</Link>}
    </div>
  </AuthPanel>;
}
