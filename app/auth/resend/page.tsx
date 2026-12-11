import { z } from "zod";
import { ActionForm } from "@/components/action-form";
import { PageHeading } from "@/components/shared";
import { database } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/supabase/config";

export const metadata = { title: "Resend confirmation", robots: { index: false, follow: false } };

async function resend(_: { error?: string; success?: string }, form: FormData) {
  "use server";
  const email = z.email().max(254).safeParse(form.get("email"));
  const db = await database();
  if (!email.success || !db) return { error: "Enter a valid email address. If the issue continues, please try again later." };
  const callback = new URL("/auth/confirm", siteUrl);
  callback.searchParams.set("next", "/dashboard");
  const { error } = await db.auth.resend({ type: "signup", email: email.data, options: { emailRedirectTo: callback.href } });
  if (error?.status === 429) return { error: "Too many attempts. Please wait before trying again." };
  return { success: "If the address has an unverified account, check your inbox for the confirmation email." };
}

export default function ResendPage() {
  return <div className="card panel auth-card"><PageHeading title="Resend confirmation" back={{ href: "/auth", label: "Log in" }} /><ActionForm action={resend} submit="Send confirmation"><label className="field">Email<input type="email" name="email" required autoComplete="email" maxLength={254} /></label></ActionForm></div>;
}
