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

  const ai = await diagnoseAI();
  const adminDb = serviceDatabase();
  const database: { configured: boolean; reachable: boolean; error?: string } = {
    configured: Boolean(adminDb),
    reachable: false,
    error: adminDb ? undefined : "SUPABASE_SERVICE_ROLE_KEY is not set in this deployment.",
  };
  if (adminDb) {
    const probe = await adminDb.rpc("relay_system_pending_followups");
    database.reachable = !probe.error;
    if (probe.error) database.error = `${probe.error.code ?? "error"}: ${probe.error.message}`;
  }

  return NextResponse.json({
    ai,
    database,
    deployment: {
      commit: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
      environment: process.env.VERCEL_ENV ?? null,
      node: process.version,
    },
  });
}
