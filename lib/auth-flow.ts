export const pendingEmailCookie = "relay-pending-email";

export function destination(path: string | null | undefined, fallback = "/dashboard") {
  if (!path || !path.startsWith("/") || path.startsWith("//") || /[\\\s\x00-\x1f\x7f]/.test(path)) return fallback;
  const parsed = URL.parse(path, "https://campusrelay.invalid");
  if (!parsed || parsed.origin !== "https://campusrelay.invalid" || /^\/(auth|onboarding)(\/|$)/i.test(parsed.pathname)) return fallback;
  return parsed.pathname + parsed.search + parsed.hash;
}

export function authPath(path: string, next?: string | null, guide = false, extras?: Record<string, string>) {
  const params = new URLSearchParams(extras);
  const target = destination(next);
  if (target !== "/dashboard") params.set("next", target);
  if (guide) params.set("guide", "1");
  return path + (params.size ? "?" + params.toString() : "");
}

export function confirmationLink(params: URLSearchParams) {
  const hash = params.get("token_hash");
  if (hash && /^[A-Za-z0-9_-]{6,300}$/.test(hash) && ["email", "signup"].includes(params.get("type") ?? "")) {
    return { type: "hash", value: hash } as const;
  }
  const code = params.get("code");
  if (code && /^[A-Za-z0-9_-]{6,300}$/.test(code)) return { type: "code", value: code } as const;
  return null;
}
