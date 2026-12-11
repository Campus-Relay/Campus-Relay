import { describe, expect, it } from "vitest";
import { resolveSiteUrl } from "../../lib/site";

describe("canonical site URL", () => {
  it("uses CampusRelay's domain instead of a Vercel alias in production", () => {
    expect(resolveSiteUrl(undefined, "https://campusrelaykl.vercel.app", "production")).toBe("https://campusrelay.online");
  });

  it("respects configured staging and canonical overrides", () => {
    expect(resolveSiteUrl(undefined, "http://localhost:3000", "preview")).toBe("http://localhost:3000");
    expect(resolveSiteUrl("https://campusrelay.online/path", "https://campusrelaykl.vercel.app", "production")).toBe("https://campusrelay.online");
  });
});
