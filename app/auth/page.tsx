import Link from "next/link";
import { authenticate } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { PageHeading } from "@/components/shared";
import { backendConfigured } from "@/lib/supabase/config";
import { one, type SearchParams } from "@/lib/data";

export const metadata = { title: "Sign in", robots: { index: false, follow: false } };

export default async function AuthPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const register = one(params.mode) === "register";
  const guide = one(params.guide) === "1";
  const next = one(params.next);
  const toggle = new URLSearchParams({ mode: register ? "login" : "register", ...(guide ? { guide: "1" } : {}), ...(next ? { next } : {}) });
  return <div className="auth-card card panel">
    <PageHeading title={register ? (guide ? "Become a guide" : "Join CampusRelay") : "Welcome back"} description={register ? "Create an account to ask questions and share what you know." : "Log in to ask, answer and save questions."} />
    {one(params.error) && <p role="alert" className="notice error">The confirmation link couldn’t be verified. Try signing in or requesting a new confirmation email.</p>}
    {backendConfigured ? <ActionForm action={authenticate} submit={register ? "Create account" : "Log in"}>
      <input type="hidden" name="mode" value={register ? "register" : "login"} />
      <input type="hidden" name="guide" value={guide ? "1" : ""} />
      <input type="hidden" name="next" value={next} />
      <label className="field">Email<input type="email" name="email" autoComplete="email" required maxLength={254} /></label>
      <label className="field">Password<input type="password" name="password" autoComplete={register ? "new-password" : "current-password"} required minLength={8} maxLength={128} /></label>
      {register && <p className="muted">By creating an account, you agree to the <Link className="text-link" href="/terms">terms of use</Link>.</p>}
    </ActionForm> : <p className="notice" role="status">Sign-in is currently unavailable. You can still browse the public pages.</p>}
    <p className="subsection muted">{register ? "Already have an account?" : "New here?"} <Link className="text-link" href={"/auth?" + toggle.toString()}>{register ? "Log in" : "Create an account"}</Link></p>
    {!register && backendConfigured && <p className="muted"><Link className="text-link" href="/auth/resend">Resend confirmation email</Link></p>}
  </div>;
}
