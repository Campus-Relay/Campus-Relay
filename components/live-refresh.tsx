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
    let lastVersion: number | undefined;
    let checking = false;
    let active = true;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 175);
    };
    const refreshVersion = (version: unknown) => {
      if (!active || typeof version !== "number" || (lastVersion !== undefined && version <= lastVersion)) return;
      lastVersion = version;
      refresh();
    };
    // The version check catches changes missed while Realtime reconnects.
    const checkVersion = async () => {
      if (checking || document.visibilityState !== "visible") return;
      checking = true;
      try {
        const { data } = await db.from("board_updates").select("version").eq("id", 1).single();
        refreshVersion(data?.version);
      } finally {
        checking = false;
      }
    };
    const channel = db.channel("board")
      .on("postgres_changes", { event: "*", schema: "public", table: "questions", filter: "moderation_status=eq.approved" }, refresh)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "board_updates" }, ({ new: row }) => refreshVersion(row.version))
      .subscribe((status) => {
        setConnected(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") refresh();
      });
    void checkVersion();
    const watchdog = window.setInterval(checkVersion, 8000);
    document.addEventListener("visibilitychange", checkVersion);
    return () => {
      active = false;
      clearTimeout(timer);
      window.clearInterval(watchdog);
      document.removeEventListener("visibilitychange", checkVersion);
      void db.removeChannel(channel);
    };
  }, [router]);
  return <div className="board-live">
    {connected && <span className="board-live-status" role="status"><span aria-hidden="true" /> Live updates</span>}
    <Button type="button" variant="outline" size="sm" onClick={() => startTransition(() => router.refresh())} disabled={pending}><RefreshCw size={14} />{pending ? "Refreshing…" : "Refresh board"}</Button>
  </div>;
}
