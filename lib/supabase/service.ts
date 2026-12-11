import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "./config";

/**
 * Server-only Supabase client authenticated with the project's privileged secret/service-role key.
 * Returns null if the key is not configured so public flows degrade gracefully.
 */
export function serviceDatabase() {
  if (typeof window !== "undefined") {
    throw new Error("serviceDatabase can only be used on the server.");
  }
  const key = process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !key) return null;
  return createClient(supabaseUrl, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
