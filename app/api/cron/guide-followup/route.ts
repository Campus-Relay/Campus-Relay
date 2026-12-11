import { NextResponse } from "next/server";
import { runGuideFollowupSweep } from "@/lib/moderation-pipeline";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization");
  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const summary = await runGuideFollowupSweep();
  return NextResponse.json(summary);
}
