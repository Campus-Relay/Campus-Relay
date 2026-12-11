import { redirect } from "next/navigation";
import { ownProfile } from "@/lib/data";
import { session } from "@/lib/supabase/server";

export function destination(path: string | null | undefined, fallback = "/dashboard") {
  return path && path.startsWith("/") && !path.startsWith("//") && !/[\\\s\x00-\x1f\x7f]/.test(path)
    && !path.startsWith("/auth") && !path.startsWith("/onboarding") ? path : fallback;
}

export async function requireMember(path: string, profileRequired = true) {
  const member = await session();
  if (!member) redirect("/auth?next=" + encodeURIComponent(path));
  if (profileRequired && !(await ownProfile())) redirect("/onboarding?next=" + encodeURIComponent(path));
  return member;
}
