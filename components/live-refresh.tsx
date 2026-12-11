"use client";

import { RefreshCw } from "lucide-react";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { backendConfigured } from "@/lib/supabase/config";
import { useLiveConnection } from "@/components/site-live";
import { Button } from "@/components/ui/button";

/** Board toolbar status and manual refresh. Automatic updates come from SiteLive. */
export function LiveRefresh() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const connected = useLiveConnection();
  return <div className="board-live">
    {backendConfigured && <span className="board-live-status" data-connected={connected} role="status"><span aria-hidden="true" />{connected ? "Live updates" : "Checking for updates"}</span>}
    <Button type="button" variant="outline" size="sm" onClick={() => startTransition(() => router.refresh())} disabled={pending}><RefreshCw size={14} />{pending ? "Refreshing…" : "Refresh board"}</Button>
  </div>;
}
