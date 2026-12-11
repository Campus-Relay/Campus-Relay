import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { backendConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/" && ["code", "token_hash", "error_code"].some((key) => request.nextUrl.searchParams.has(key))) {
    const next = request.nextUrl.clone();
    next.pathname = "/auth/confirm";
    const response = NextResponse.redirect(next);
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  }
  let response = NextResponse.next({ request });
  if (!backendConfigured || !request.cookies.getAll().some(({ name }) => name.startsWith("sb-"))) return response;
  const db = createServerClient(supabaseUrl!, supabaseKey!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(updates, headers) {
        updates.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        updates.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([name, value]) => response.headers.set(name, value));
        response.headers.set("Cache-Control", "private, no-store");
      },
    },
  });
  await db.auth.getClaims();
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|brand/|images/|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|woff2)$).*)"] };
