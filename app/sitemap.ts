import { directory, questionFields } from "@/lib/data";
import { database } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/site";
import type { MetadataRoute } from "next";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [db, universities] = await Promise.all([database(), directory()]);
  const { data } = db ? await db.from("questions").select(questionFields).eq("moderation_status", "approved").eq("anonymous", false).is("hidden_at", null).is("deleted_at", null).order("created_at", { ascending: false }).limit(1000) : { data: [] };
  const url = (path: string) => new URL(path, siteUrl).href;
  return ["/", "/board", "/universities", "/knowledge", "/resources", "/leaderboard", "/guidelines", "/privacy", "/terms"].map((path) => ({ url: url(path) }))
    .concat(universities.map(({ slug }) => ({ url: url("/universities/" + slug) })), (data ?? []).map(({ slug, updated_at }) => ({ url: url("/q/" + slug), lastModified: updated_at })));
}
