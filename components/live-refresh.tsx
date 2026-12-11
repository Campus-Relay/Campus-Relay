"use client";

import { createBrowserClient } from "@supabase/ssr";
import { RefreshCw } from "lucide-react";
import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { backendConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/config";
import { Button } from "@/components/ui/button";

export function LiveRefresh() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  useEffect(() => {
    if (!backendConfigured) return;
    const db = createBrowserClient(supabaseUrl!, supabaseKey!);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const channel = db.channel("board")
      .on("postgres_changes", { event: "*", schema: "public", table: "questions" }, () => {
        clearTimeout(timer);
        timer = setTimeout(() => router.refresh(), 750);
      }).subscribe();
    return () => {
      clearTimeout(timer);
      void db.removeChannel(channel);
    };
  }, [router]);
  return <Button type="button" variant="outline" size="sm" onClick={() => startTransition(() => router.refresh())} disabled={pending}><RefreshCw size={14} />{pending ? "Refreshing…" : "Refresh board"}</Button>;
}
