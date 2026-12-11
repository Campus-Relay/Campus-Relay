import { describe, expect, it } from "vitest";
import { rank, ranks } from "../../lib/community";
import { answerSchema, authSchema, questionSchema, sourceSchema } from "../../lib/validation";

describe("community input and rank rules", () => {
  it("moves ranks at each threshold", () => {
    for (const [index, [threshold, label]] of ranks.entries()) {
      expect(rank(threshold)).toBe(label);
      if (index > 0) expect(rank(threshold - 1)).toBe(ranks[index - 1][1]);
    }
    expect(rank(-5)).toBe("New Guide");
  });
  it("requires a meaningful question and valid email registration", () => {
    const input = { title: "Where can I find housing near campus?", body: "I am looking for general tips from students who moved recently.", university: null, topic: "housing", extra: [], language: "" };
    expect(questionSchema.safeParse(input).success).toBe(true);
    expect(questionSchema.safeParse({ ...input, title: "Short" }).success).toBe(false);
    expect(authSchema.safeParse({ email: "bad@", password: "a-long-password" }).success).toBe(false);
  });
  it("allows HTTP sources and rejects other protocols and URL credentials", () => {
    expect(sourceSchema.safeParse("https://www.imi.gov.my/").success).toBe(true);
    expect(sourceSchema.safeParse("http://www.imi.gov.my/").success).toBe(true);
    expect(sourceSchema.safeParse("javascript:alert(1)").success).toBe(false);
    expect(sourceSchema.safeParse("https://name:password@example.org").success).toBe(false);
    expect(answerSchema.safeParse({ body: "A real contribution goes here.", kind: "verified", sources: [] }).success).toBe(false);
  });
});
