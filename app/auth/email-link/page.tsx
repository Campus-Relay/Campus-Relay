import { redirect } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "@/components/action-form";
import { AuthPanel } from "@/components/auth-panel";
import { authPath } from "@/lib/auth-flow";
import { one, type SearchParams } from "@/lib/data";
import { siteOrigin } from "@/lib/site";
import { database, session } from "@/lib/supabase/server";

export const metadata = { title: "Email me a sign-in link", robots: { index: false, follow: false } };

async function sendLink(next: string, _: { error?: string; success?: string }, form: FormData) {
  "use server";
  const email = z.email().max(254).safeParse(String(form.get("email") ?? "").trim());
  if (!email.success) return { error: "Enter a valid email address." };
  const db = await database();
  if (!db || process.env.EMAIL_SIGN_IN_ENABLED !== "1") return { error: "Email sign-in is currently unavailable." };
  const callback = new URL(authPath("/auth/confirm", next, false, { intent: "login" }), await siteOrigin());
  const { error } = await db.auth.signInWithOtp({
    email: email.data, options: { shouldCreateUser: false, emailRedirectTo: callback.href },
  });
  if (error?.status === 429) return { error: "Too many attempts. Wait a moment and try again." };
  if ((error?.status ?? 0) >= 500) return { error: "We couldn’t send a link right now. Try again shortly." };
  return { success: "If an account uses this address, a sign-in link is on its way." };
}

export default async function EmailLink({ searchParams }: { searchParams: SearchParams }) {
  const [params, member] = await Promise.all([searchParams, session()]);
  const next = one(params.next);
  if (member) redirect(authPath("/onboarding", next));
  if (process.env.EMAIL_SIGN_IN_ENABLED !== "1") redirect(authPath("/auth", next));
  return <AuthPanel title="Email me a sign-in link" description="Use the email address on your CampusRelay account." tone="email"
    back={{ href: authPath("/auth", next), label: "Back to log in" }}>
    <ActionForm action={sendLink.bind(null, next)} submit="Send sign-in link" pendingLabel="Sending…">
      <label className="field">Email address<input type="email" name="email" required autoComplete="email" maxLength={254} /></label>
    </ActionForm>
  </AuthPanel>;
}
