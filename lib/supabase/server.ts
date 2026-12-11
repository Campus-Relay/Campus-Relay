import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import { backendConfigured, supabaseKey, supabaseUrl } from "./config";

export const database = cache(async () => {
  if (!backendConfigured) return null;
  const store = await cookies();
  return createServerClient(supabaseUrl!, supabaseKey!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (updates) => {
        try {
          updates.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Server components cannot write cookies. The request proxy refreshes them.
        }
      },
    },
  });
});

export const session = cache(async () => {
  const db = await database();
  if (!db) return null;
  const { data } = await db.auth.getClaims();
  return typeof data?.claims.sub === "string" ? { id: data.claims.sub, db } : null;
});
