import type { requireAdmin } from "@/lib/access";

export type AdminDb = Awaited<ReturnType<typeof requireAdmin>>["db"];
export type AdminParams = Record<string, string | string[] | undefined>;
