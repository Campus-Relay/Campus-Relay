import { describe, expect, it } from "vitest";
import { authPath, confirmationLink, destination } from "../../lib/auth-flow";

describe("email confirmation handoff", () => {
  it("reads direct email tokens and Supabase PKCE codes", () => {
    expect(confirmationLink(new URLSearchParams("token_hash=some-token&type=email"))).toEqual({ type: "hash", value: "some-token" });
    expect(confirmationLink(new URLSearchParams("code=some-auth-code"))).toEqual({ type: "code", value: "some-auth-code" });
    expect(confirmationLink(new URLSearchParams("token_hash=some-token&type=recovery"))).toBeNull();
  });
  it("keeps the intended local discussion or task across auth", () => {
    expect(authPath("/auth/confirm", "/q/student-question?sort=newest#answers", true, { intent: "signup" }))
      .toBe("/auth/confirm?intent=signup&next=%2Fq%2Fstudent-question%3Fsort%3Dnewest%23answers&guide=1");
    expect(authPath("/auth/confirm", "/dashboard", false, { intent: "signup" })).toBe("/auth/confirm?intent=signup");
    for (const unsafe of ["https://outside.example", "//outside.example", "/\\outside.example", "/auth", "/q/../onboarding"]) {
      expect(destination(unsafe)).toBe("/dashboard");
    }
  });
});
