"use client";

import { RefreshCw } from "lucide-react";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { backendConfigured } from "@/lib/supabase/config";
import { Button } from "@/components/ui/button";

/** Board toolbar status and manual refresh. Automatic updates come from SiteLive. */
export function LiveRefresh() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return <div className="board-live">
    {backendConfigured && <span className="board-live-status" role="status"><span aria-hidden="true" /> Live updates</span>}
    <Button type="button" variant="outline" size="sm" onClick={() => startTransition(() => router.refresh())} disabled={pending}><RefreshCw size={14} />{pending ? "Refreshing…" : "Refresh board"}</Button>
  </div>;
}
