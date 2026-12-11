import { headers } from "next/headers";

const deploymentHost = /\.vercel\.app$/i;
const validHost = /^[a-z0-9.-]+(:\d{1,5})?$/i;

function origin(value: string | undefined) {
  if (!value?.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

async function requestOrigin() {
  const request = await headers();
  const host = (request.get("x-forwarded-host") ?? request.get("host") ?? "").split(",")[0].trim().toLowerCase();
  if (!validHost.test(host)) return null;
  const proto = request.get("x-forwarded-proto")?.split(",")[0].trim();
  const protocol = proto === "https" || proto === "http" ? proto : /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? "http" : "https";
  return protocol + "://" + host;
}

// Supabase falls back to the dashboard Site URL when the redirect it receives is not allowed.
// Use the canonical origin for email links, but never send a production visitor to a Vercel preview host.
export async function siteOrigin() {
  const configured = origin(process.env.SITE_URL) ?? origin(process.env.NEXT_PUBLIC_SITE_URL);
  const current = await requestOrigin();
  if (!configured) return current ?? "http://localhost:3000";
  if (current && deploymentHost.test(new URL(configured).hostname) && !deploymentHost.test(new URL(current).hostname)) {
    return current;
  }
  return configured;
}
