import { siteUrl } from "@/lib/supabase/config";
import type { MetadataRoute } from "next";
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/dashboard", "/auth", "/onboarding", "/ask", "/notifications", "/saved", "/settings", "/api/"] }, sitemap: new URL("/sitemap.xml", siteUrl).href };
}
