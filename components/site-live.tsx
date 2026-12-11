"use client";

import { createBrowserClient } from "@supabase/ssr";
import { createContext, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { backendConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/config";

/**
 * Refreshes the current page when public content changes, on every page.
 * The board version counter is bumped by the database on every approval, edit,
 * hide and anonymous post, so one subscription covers the whole site.
 */
const LiveStatus = createContext(false);

export function useLiveConnection() {
  return useContext(LiveStatus);
}

export function SiteLive({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    if (!backendConfigured) return;
    const db = createBrowserClient(supabaseUrl!, supabaseKey!);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastVersion: number | undefined;
    let checking = false;
    let active = true;

    const refresh = () => {
      if (!active) return;
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 300);
    };
    const refreshVersion = (version: unknown) => {
      if (typeof version !== "number") return;
      if (lastVersion !== undefined && version <= lastVersion) return;
      lastVersion = version;
      refresh();
    };
    // Catches changes missed while Realtime reconnects.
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

    const channel = db
      .channel("site")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "board_updates" }, ({ new: row }) =>
        refreshVersion(row.version),
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "questions", filter: "moderation_status=eq.approved" },
        refresh,
      )
      .subscribe((status) => {
        if (!active) return;
        setConnected(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") void checkVersion();
      });

    void checkVersion();
    const watchdog = window.setInterval(checkVersion, 10000);
    document.addEventListener("visibilitychange", checkVersion);
    return () => {
      active = false;
      clearTimeout(timer);
      window.clearInterval(watchdog);
      document.removeEventListener("visibilitychange", checkVersion);
      void db.removeChannel(channel);
    };
  }, [router]);
  return <LiveStatus.Provider value={connected}>{children}</LiveStatus.Provider>;
}
