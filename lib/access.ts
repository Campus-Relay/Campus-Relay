import { redirect } from "next/navigation";
import { ownProfile } from "@/lib/data";
import { session } from "@/lib/supabase/server";
import { authPath } from "./auth-flow";
export { destination } from "./auth-flow";

export async function requireMember(path: string, profileRequired = true) {
  const member = await session();
  if (!member) redirect(authPath("/auth", path));
  const suspended = await member.db.rpc("relay_account_suspended");
  if (suspended.error) throw new Error("Could not verify account access");
  if (suspended.data) redirect("/auth/restricted");
  if (profileRequired && !(await ownProfile())) redirect(authPath("/onboarding", path));
  return member;
}

export async function requireAdmin() {
  const member = await session();
  if (!member) redirect("/");
  const result = await member.db.rpc("relay_is_admin");
  if (result.error || result.data !== true) redirect("/");
  return member;
}
