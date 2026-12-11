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

// Canonical links and Auth callbacks share a trusted origin for each environment.
export function resolveSiteUrl(override?: string, publicUrl?: string, environment?: string) {
  const configured = origin(override) ?? origin(publicUrl);
  if (environment !== "production") return configured ?? "http://localhost:3000";
  if (configured?.startsWith("https://") && !/\.vercel\.app$/i.test(new URL(configured).hostname)) return configured;
  return "https://campusrelay.online";
}

export const siteUrl = resolveSiteUrl(process.env.SITE_URL, process.env.NEXT_PUBLIC_SITE_URL, process.env.VERCEL_ENV);
