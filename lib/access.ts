import { redirect } from "next/navigation";
import { ownProfile } from "@/lib/data";
import { session } from "@/lib/supabase/server";
import { authPath } from "./auth-flow";
export { destination } from "./auth-flow";

export async function requireMember(path: string, profileRequired = true) {
  const member = await session();
  if (!member) redirect(authPath("/auth", path));
  if (profileRequired && !(await ownProfile())) redirect(authPath("/onboarding", path));
  return member;
}
