import { NextResponse } from "next/server";
import { diagnoseAI } from "@/lib/ai";
import { serviceDatabase } from "@/lib/supabase/service";
import { session } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Admin-only check of the keys that automated moderation needs. This route mutates nothing. */
export async function GET() {
  const member = await session();
  if (!member) {
    return NextResponse.json({ error: "Sign in as an admin to run this check." }, { status: 401 });
  }
  const admin = await member.db.rpc("relay_is_admin");
  if (admin.error || admin.data !== true) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const adminDb = serviceDatabase();
  const database: { configured: boolean; reachable: boolean; error?: string } = {
    configured: Boolean(adminDb),
    reachable: false,
    error: adminDb ? undefined : "Set SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY in this deployment.",
  };
  const sentinel = "00000000-0000-0000-0000-000000000000";
  const [ai, moderation, matching] = await Promise.all([
    diagnoseAI(),
    adminDb?.rpc("relay_system_apply_verdict", { target: sentinel, item: "health", decision: "approved", reason_value: "Health probe", content: {} }),
    adminDb?.rpc("relay_system_match_candidates", { target: sentinel, max_slots: 0, allow_escalation: false }),
  ]);
  const dbError = moderation?.error ?? matching?.error;
  database.reachable = Boolean(adminDb && !dbError);
  if (dbError) database.error = `${dbError.code || "error"}: Check migration 202612110010 and the privileged key.`;

  return NextResponse.json({
    ai,
    database,
    deployment: {
      commit: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
      environment: process.env.VERCEL_ENV ?? null,
      node: process.version,
    },
  }, { headers: { "Cache-Control": "private, no-store" } });
}
