import { cookies } from "next/headers";
import { z } from "zod";
import { ActionForm } from "@/components/action-form";
import { AuthPanel } from "@/components/auth-panel";
import { authPath, pendingEmailCookie } from "@/lib/auth-flow";
import { one, type SearchParams } from "@/lib/data";
import { database } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/site";

export const metadata = { title: "Resend confirmation", robots: { index: false, follow: false } };

async function resend(next: string, guide: boolean, _: { error?: string; success?: string }, form: FormData) {
  "use server";
  const email = z.email().max(254).safeParse(form.get("email"));
  const db = await database();
  if (!email.success || !db) return { error: "Enter a valid email address. If the issue continues, try again later." };
  const callback = new URL(authPath("/auth/confirm", next, guide, { intent: "signup" }), await siteOrigin());
  const { error } = await db.auth.resend({ type: "signup", email: email.data, options: { emailRedirectTo: callback.href } });
  if (error?.status === 429) return { error: "Too many attempts. Please wait before trying again." };
  if ((error?.status ?? 0) >= 500) return { error: "We couldn’t send a new link right now. Please try again shortly." };
  return { success: "If your account still needs confirmation, a new link is on its way. Check your spam folder too." };
}

export default async function ResendPage({ searchParams }: { searchParams: SearchParams }) {
  const [params, cookieStore] = await Promise.all([searchParams, cookies()]);
  const next = one(params.next);
  const guide = one(params.guide) === "1";
  const email = cookieStore.get(pendingEmailCookie)?.value;
  return <AuthPanel title="Send a new confirmation link" description="Use the email address you signed up with." tone="email"
    back={{ href: authPath("/auth", next, guide), label: "Back to log in" }}>
    <ActionForm action={resend.bind(null, next, guide)} submit="Send confirmation email" pendingLabel="Sending…">
      <label className="field">Email address<input type="email" name="email" defaultValue={email} required autoComplete="email" maxLength={254} /></label>
    </ActionForm>
  </AuthPanel>;
}
