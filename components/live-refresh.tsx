"use client";

import { createBrowserClient } from "@supabase/ssr";
import { RefreshCw } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { backendConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/config";
import { Button } from "@/components/ui/button";

export function LiveRefresh() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    if (!backendConfigured) return;
    const db = createBrowserClient(supabaseUrl!, supabaseKey!);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 175);
    };
    const channel = db.channel("board")
      .on("postgres_changes", { event: "*", schema: "public", table: "questions", filter: "moderation_status=eq.approved" }, refresh)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "board_updates" }, refresh)
      .subscribe((status) => {
        setConnected(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") refresh();
      });
    return () => {
      clearTimeout(timer);
      void db.removeChannel(channel);
    };
  }, [router]);
  return <div className="board-live">
    {connected && <span className="board-live-status" role="status"><span aria-hidden="true" /> Live updates</span>}
    <Button type="button" variant="outline" size="sm" onClick={() => startTransition(() => router.refresh())} disabled={pending}><RefreshCw size={14} />{pending ? "Refreshing…" : "Refresh board"}</Button>
  </div>;
}
