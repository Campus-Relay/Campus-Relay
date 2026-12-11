import { NextResponse, type NextRequest } from "next/server";
import { authPath, confirmationLink, pendingEmailCookie } from "@/lib/auth-flow";
import { database, session } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = params.get("next");
  const guide = params.get("guide") === "1";
  const credential = confirmationLink(params);
  const [db, existing] = await Promise.all([database(), session()]);
  let signedIn = Boolean(existing);
  if (!signedIn && db && credential?.type === "code") {
    const { data } = await db.auth.exchangeCodeForSession(credential.value);
    signedIn = Boolean(data.session);
  }
  const path = signedIn ? authPath("/onboarding", next, guide) : authPath("/auth", next, guide, { notice: "email-link" });
  const response = NextResponse.redirect(new URL(path, request.url));
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  if (signedIn) response.cookies.delete(pendingEmailCookie);
  return response;
}
